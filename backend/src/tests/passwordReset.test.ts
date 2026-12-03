import { describe, it, expect, afterAll, beforeEach } from 'vitest';
import supertest from 'supertest';
import { UserRole } from '@prisma/client';
import app from '../app';
import { prisma } from '../config/prisma';
import {
  clearCapturedTestEmails,
  getCapturedTestEmails,
} from '../services/mailer.service';
import { hashPassword, sha256Hex } from '../utils/crypto';

const request = supertest(app);
const createdEmails: string[] = [];

function uniqueEmail(prefix: string): string {
  const email = `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@test.psms.local`;
  createdEmails.push(email);
  return email;
}

describe('Phase 2 Password Recovery & Session Invalidation', () => {
  beforeEach(() => {
    clearCapturedTestEmails();
  });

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
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    }
    await prisma.$disconnect();
  });

  it('never leaks raw reset tokens in HTTP responses and stores only SHA-256 hash', async () => {
    const email = uniqueEmail('reset.user');
    const regRes = await request.post('/api/auth/register').send({
      fullName: 'Reset Customer',
      email,
      password: 'OldPassword123!',
    });
    const preResetToken = regRes.body.data.token as string;

    const unknownRes = await request
      .post('/api/auth/forgot-password')
      .send({ email: 'does.not.exist@test.psms.local' });
    expect(unknownRes.status).toBe(200);
    expect(getCapturedTestEmails().length).toBe(0);

    const forgotRes = await request
      .post('/api/auth/forgot-password')
      .send({ email });
    expect(forgotRes.status).toBe(200);
    expect(forgotRes.body.data).toBeUndefined();
    expect(JSON.stringify(forgotRes.body)).not.toContain('token=');

    const sentEmails = getCapturedTestEmails();
    expect(sentEmails.length).toBe(1);
    const rawToken = sentEmails[0].meta?.resetToken;
    expect(rawToken).toBeDefined();

    // Database must store SHA-256 hash, never raw token
    const storedToken = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: sha256Hex(rawToken!) },
    });
    expect(storedToken).not.toBeNull();
    expect(storedToken?.tokenHash).not.toBe(rawToken);

    // Reset password using rawToken
    const resetRes = await request.post('/api/auth/reset-password').send({
      token: rawToken,
      newPassword: 'BrandNewPassword789!',
    });
    expect(resetRes.status).toBe(200);

    // Single-use enforcement: second attempt must fail
    const reuseRes = await request.post('/api/auth/reset-password').send({
      token: rawToken,
      newPassword: 'AnotherPassword789!',
    });
    expect(reuseRes.status).toBe(400);

    // Pre-reset JWT session must be invalidated immediately
    const oldSessionCheck = await request
      .get('/api/users/me')
      .set('Authorization', `Bearer ${preResetToken}`);
    expect(oldSessionCheck.status).toBe(401);

    // Old password rejected, new password succeeds
    const oldLogin = await request.post('/api/auth/login').send({
      email,
      password: 'OldPassword123!',
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request.post('/api/auth/login').send({
      email,
      password: 'BrandNewPassword789!',
    });
    expect(newLogin.status).toBe(200);
  });

  it('rejects expired password reset tokens', async () => {
    const email = uniqueEmail('expired.reset');
    const user = await prisma.user.create({
      data: {
        fullName: 'Expired Token User',
        email,
        passwordHash: await hashPassword('Password123!'),
        role: UserRole.PHOTOGRAPHER,
        isActive: true,
      },
    });

    const rawToken = 'abcdef1234567890abcdef1234567890';
    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256Hex(rawToken),
        expiresAt: new Date(Date.now() - 60_000),
      },
    });

    const res = await request.post('/api/auth/reset-password').send({
      token: rawToken,
      newPassword: 'UpdatedPassword123!',
    });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_OR_EXPIRED_RESET_TOKEN');
  });
});
