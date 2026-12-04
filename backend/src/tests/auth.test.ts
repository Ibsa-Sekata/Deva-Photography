import { describe, it, expect, afterAll } from 'vitest';
import supertest from 'supertest';
import { UserRole } from '@prisma/client';
import app from '../app';
import { prisma } from '../config/prisma';
import { hashPassword } from '../utils/crypto';

const request = supertest(app);
const createdEmails: string[] = [];

function uniqueEmail(prefix: string): string {
  const email = `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@test.psms.local`;
  createdEmails.push(email);
  return email;
}

describe('Phase 2 Auth, Initial ADMIN Protection, and Session Invalidation', () => {
  afterAll(async () => {
    if (createdEmails.length > 0) {
      const users = await prisma.user.findMany({
        where: { email: { in: createdEmails } },
        select: { id: true },
      });
      const userIds = users.map((u) => u.id);

      if (userIds.length > 0) {
        await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.revokedToken.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.passwordResetToken.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.customerProfile.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.photographerProfile.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    }
    await prisma.$disconnect();
  });

  it('registers a CUSTOMER account with customer_profiles and never leaks passwordHash', async () => {
    const email = uniqueEmail('cust.reg');
    const res = await request.post('/api/auth/register').send({
      fullName: 'Abebe Bikila',
      email,
      phone: '+251911223344',
      password: 'Password123!',
      address: 'Bole, Addis Ababa',
      preferredContactMethod: 'EMAIL',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeTypeOf('string');
    expect(res.body.data.user.role).toBe('CUSTOMER');
    expect(res.body.data.user.mustChangePassword).toBe(false);
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.user.customerProfile).toBeDefined();
    expect(res.body.data.user.customerProfile.address).toBe('Bole, Addis Ababa');
  });

  it('rejects privilege escalation (role field) and duplicate email during registration', async () => {
    const email = uniqueEmail('cust.dup');
    const roleAttempt = await request.post('/api/auth/register').send({
      fullName: 'Attacker',
      email,
      password: 'Password123!',
      role: 'ADMIN',
    });
    expect(roleAttempt.status).toBe(400);

    const first = await request.post('/api/auth/register').send({
      fullName: 'Valid Customer',
      email,
      password: 'Password123!',
    });
    expect(first.status).toBe(201);

    const duplicate = await request.post('/api/auth/register').send({
      fullName: 'Duplicate Customer',
      email,
      password: 'Password123!',
    });
    expect(duplicate.status).toBe(409);
  });

  it('returns identical generic 401 errors for missing email, wrong password, and inactive account', async () => {
    const email = uniqueEmail('inactive');
    const passwordHash = await hashPassword('Secret123!');
    await prisma.user.create({
      data: {
        fullName: 'Inactive Photographer',
        email,
        passwordHash,
        role: UserRole.PHOTOGRAPHER,
        isActive: false,
      },
    });

    const missingRes = await request.post('/api/auth/login').send({
      email: 'nonexistent.user@test.psms.local',
      password: 'WrongPassword1!',
    });
    const wrongPassRes = await request.post('/api/auth/login').send({
      email,
      password: 'WrongPassword1!',
    });
    const inactiveRes = await request.post('/api/auth/login').send({
      email,
      password: 'Secret123!',
    });

    expect(missingRes.status).toBe(401);
    expect(wrongPassRes.status).toBe(401);
    expect(inactiveRes.status).toBe(401);
    expect(missingRes.body.message).toBe('Invalid email or password.');
    expect(wrongPassRes.body.message).toBe('Invalid email or password.');
    expect(inactiveRes.body.message).toBe('Invalid email or password.');
  });

  it('verifies seeded initial ADMIN exists and is active without modifying it', async () => {
    const seededAdmin = await prisma.user.findFirst({
      where: { role: UserRole.ADMIN, email: 'admin@devaphotography.local' },
      select: { id: true, mustChangePassword: true, isActive: true, role: true },
    });

    expect(seededAdmin).not.toBeNull();
    expect(seededAdmin?.role).toBe(UserRole.ADMIN);
    expect(seededAdmin?.isActive).toBe(true);
    expect(typeof seededAdmin?.mustChangePassword).toBe('boolean');
  });

  it('forces initial ADMIN password change before protected access and invalidates prior sessions', async () => {
    const email = uniqueEmail('admin.forced');
    const initialHash = await hashPassword('InitialAdmin123!');
    await prisma.user.create({
      data: {
        fullName: 'Test Admin',
        email,
        passwordHash: initialHash,
        role: UserRole.ADMIN,
        isActive: true,
        mustChangePassword: true,
      },
    });

    const loginRes = await request.post('/api/auth/login').send({
      email,
      password: 'InitialAdmin123!',
    });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.mustChangePassword).toBe(true);
    const oldToken = loginRes.body.data.token as string;

    // /api/auth/me is allowed so UI knows user must change password
    const meBefore = await request
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${oldToken}`);
    expect(meBefore.status).toBe(200);
    expect(meBefore.body.data.user.mustChangePassword).toBe(true);

    // Normal protected endpoint is blocked until password change
    const blockedRes = await request
      .get('/api/users/me')
      .set('Authorization', `Bearer ${oldToken}`);
    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body.code).toBe('PASSWORD_CHANGE_REQUIRED');

    // Change password
    const changeRes = await request
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${oldToken}`)
      .send({
        currentPassword: 'InitialAdmin123!',
        newPassword: 'NewStrongAdmin456!',
      });

    expect(changeRes.status).toBe(200);
    expect(changeRes.body.data.user.mustChangePassword).toBe(false);
    const newToken = changeRes.body.data.token as string;
    expect(newToken).not.toBe(oldToken);

    // Old JWT must be invalidated by tokenVersion increment
    const oldTokenAttempt = await request
      .get('/api/users/me')
      .set('Authorization', `Bearer ${oldToken}`);
    expect(oldTokenAttempt.status).toBe(401);

    // New JWT accesses protected endpoint cleanly
    const allowedRes = await request
      .get('/api/users/me')
      .set('Authorization', `Bearer ${newToken}`);
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.body.data.user.mustChangePassword).toBe(false);
  });

  it('revokes JWT on logout so it cannot be reused', async () => {
    const email = uniqueEmail('cust.logout');
    const regRes = await request.post('/api/auth/register').send({
      fullName: 'Logout Tester',
      email,
      password: 'Password123!',
    });
    const token = regRes.body.data.token as string;

    const logoutRes = await request
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await request
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(afterLogout.status).toBe(401);
  });
});
