import { describe, it, expect, beforeAll, afterAll } from 'vitest';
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

describe('Phase 3A — Admin User and Staff Management', () => {
  let adminToken = '';
  let customerToken = '';
  let photographerToken = '';
  let adminUserId = '';

  beforeAll(async () => {
    const password = 'UserMgmt123!';
    const passwordHash = await hashPassword(password);

    const adminEmail = uniqueEmail('p3a.admin');
    const custEmail = uniqueEmail('p3a.cust');
    const photoEmail = uniqueEmail('p3a.photo');

    const admin = await prisma.user.create({
      data: {
        fullName: 'Phase3A Admin',
        email: adminEmail,
        passwordHash,
        role: UserRole.ADMIN,
        isActive: true,
        mustChangePassword: false,
      },
    });
    adminUserId = admin.id.toString();

    await prisma.user.create({
      data: {
        fullName: 'Phase3A Customer',
        email: custEmail,
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
        customerProfile: { create: { address: 'Bole' } },
      },
    });

    await prisma.user.create({
      data: {
        fullName: 'Phase3A Photographer',
        email: photoEmail,
        passwordHash,
        role: UserRole.PHOTOGRAPHER,
        isActive: true,
        photographerProfile: { create: { specialization: 'Events' } },
      },
    });

    const [aRes, cRes, pRes] = await Promise.all([
      request.post('/api/auth/login').send({ email: adminEmail, password }),
      request.post('/api/auth/login').send({ email: custEmail, password }),
      request.post('/api/auth/login').send({ email: photoEmail, password }),
    ]);

    adminToken = aRes.body.data.token;
    customerToken = cRes.body.data.token;
    photographerToken = pRes.body.data.token;
  });

  afterAll(async () => {
    if (createdEmails.length > 0) {
      const users = await prisma.user.findMany({
        where: { email: { in: createdEmails } },
        select: { id: true },
      });
      const userIds = users.map((u) => u.id);
      if (userIds.length > 0) {
        await prisma.auditLog.deleteMany({
          where: {
            OR: [{ userId: { in: userIds } }, { entityId: { in: userIds } }],
          },
        });
        await prisma.revokedToken.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.customerProfile.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.photographerProfile.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    }
    await prisma.$disconnect();
  });

  it('denies CUSTOMER and PHOTOGRAPHER access to /api/admin/users endpoints', async () => {
    const custRes = await request
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${customerToken}`);
    const photoRes = await request
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${photographerToken}`);

    expect(custRes.status).toBe(403);
    expect(photoRes.status).toBe(403);
  });

  it('allows ADMIN to create PHOTOGRAPHER, update, deactivate (revoking session), and reactivate', async () => {
    const staffEmail = uniqueEmail('staff.photo');

    // Create PHOTOGRAPHER
    const createRes = await request
      .post('/api/admin/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fullName: 'Dawit Tesfaye',
        email: staffEmail,
        phone: '+251911555666',
        password: 'StaffPassword123!',
        role: 'PHOTOGRAPHER',
        specialization: 'Wedding & Studio',
        bio: 'Lead photographer',
      });

    expect(createRes.status).toBe(201);
    const createdId = createRes.body.data.user.id as string;
    expect(createRes.body.data.user.role).toBe('PHOTOGRAPHER');
    expect(createRes.body.data.user.passwordHash).toBeUndefined();
    expect(createRes.body.data.user.photographerProfile.specialization).toBe(
      'Wedding & Studio'
    );

    // Photographer logs in
    const loginRes = await request.post('/api/auth/login').send({
      email: staffEmail,
      password: 'StaffPassword123!',
    });
    expect(loginRes.status).toBe(200);
    const staffToken = loginRes.body.data.token as string;

    // List and get by ID
    const listRes = await request
      .get('/api/admin/users?role=PHOTOGRAPHER&search=Dawit')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(
      listRes.body.data.items.some((u: { id: string }) => u.id === createdId)
    ).toBe(true);

    const getRes = await request
      .get(`/api/admin/users/${createdId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(getRes.status).toBe(200);

    // Update user
    const updateRes = await request
      .patch(`/api/admin/users/${createdId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        fullName: 'Dawit T.',
        specialization: 'Editorial Portraits',
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.user.fullName).toBe('Dawit T.');
    expect(updateRes.body.data.user.photographerProfile.specialization).toBe(
      'Editorial Portraits'
    );

    // Deactivate user -> immediately invalidates existing JWT
    const deactivateRes = await request
      .patch(`/api/admin/users/${createdId}/deactivate`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deactivateRes.status).toBe(200);
    expect(deactivateRes.body.data.user.isActive).toBe(false);

    const sessionAfterDeactivate = await request
      .get('/api/users/me')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(sessionAfterDeactivate.status).toBe(401);

    // Reactivate user -> can log in again
    const reactivateRes = await request
      .patch(`/api/admin/users/${createdId}/reactivate`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(reactivateRes.status).toBe(200);
    expect(reactivateRes.body.data.user.isActive).toBe(true);

    const reloginRes = await request.post('/api/auth/login').send({
      email: staffEmail,
      password: 'StaffPassword123!',
    });
    expect(reloginRes.status).toBe(200);
  });

  it('prevents ADMIN from deactivating self or the initial seeded ADMIN (id=1)', async () => {
    const selfDeactivate = await request
      .patch(`/api/admin/users/${adminUserId}/deactivate`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(selfDeactivate.status).toBe(400);

    const primaryDeactivate = await request
      .patch('/api/admin/users/1/deactivate')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(primaryDeactivate.status).toBe(403);
  });
});
