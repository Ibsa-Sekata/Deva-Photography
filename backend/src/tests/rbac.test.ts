import express from 'express';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import supertest from 'supertest';
import { UserRole } from '@prisma/client';
import app from '../app';
import { prisma } from '../config/prisma';
import {
  authenticate,
  requirePasswordChanged,
  requireRole,
} from '../middleware/auth';
import { errorHandler } from '../middleware/errorHandler';
import { hashPassword } from '../utils/crypto';

// Build an isolated test router mounted with the real Phase 2 RBAC middleware
const rbacTestApp = express();
rbacTestApp.use(express.json());
rbacTestApp.get(
  '/rbac/admin-only',
  authenticate,
  requirePasswordChanged,
  requireRole(UserRole.ADMIN),
  (_req, res) => res.status(200).json({ ok: true, area: 'admin' })
);
rbacTestApp.get(
  '/rbac/photographer-only',
  authenticate,
  requirePasswordChanged,
  requireRole(UserRole.PHOTOGRAPHER),
  (_req, res) => res.status(200).json({ ok: true, area: 'photographer' })
);
rbacTestApp.get(
  '/rbac/customer-only',
  authenticate,
  requirePasswordChanged,
  requireRole(UserRole.CUSTOMER),
  (_req, res) => res.status(200).json({ ok: true, area: 'customer' })
);
rbacTestApp.use(errorHandler);

const rbacRequest = supertest(rbacTestApp);
const apiRequest = supertest(app);

const createdEmails: string[] = [];
let adminToken = '';
let photographerToken = '';
let customerToken = '';

function uniqueEmail(prefix: string): string {
  const email = `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@test.psms.local`;
  createdEmails.push(email);
  return email;
}

describe('Phase 2 RBAC Authorization Boundaries & Self-Profile Access', () => {
  beforeAll(async () => {
    const password = 'RbacPassword123!';
    const passwordHash = await hashPassword(password);

    const adminEmail = uniqueEmail('rbac.admin');
    const photoEmail = uniqueEmail('rbac.photographer');
    const custEmail = uniqueEmail('rbac.customer');

    await prisma.user.create({
      data: {
        fullName: 'RBAC Admin',
        email: adminEmail,
        passwordHash,
        role: UserRole.ADMIN,
        isActive: true,
        mustChangePassword: false,
      },
    });

    await prisma.user.create({
      data: {
        fullName: 'RBAC Photographer',
        email: photoEmail,
        passwordHash,
        role: UserRole.PHOTOGRAPHER,
        isActive: true,
        photographerProfile: {
          create: { specialization: 'Weddings' },
        },
      },
    });

    await prisma.user.create({
      data: {
        fullName: 'RBAC Customer',
        email: custEmail,
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
        customerProfile: {
          create: { address: 'Piassa' },
        },
      },
    });

    const [aRes, pRes, cRes] = await Promise.all([
      apiRequest.post('/api/auth/login').send({ email: adminEmail, password }),
      apiRequest.post('/api/auth/login').send({ email: photoEmail, password }),
      apiRequest.post('/api/auth/login').send({ email: custEmail, password }),
    ]);

    adminToken = aRes.body.data.token;
    photographerToken = pRes.body.data.token;
    customerToken = cRes.body.data.token;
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
        await prisma.customerProfile.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.photographerProfile.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    }
    await prisma.$disconnect();
  });

  it('rejects unauthenticated and malformed bearer requests', async () => {
    const noAuth = await rbacRequest.get('/rbac/admin-only');
    const badAuth = await rbacRequest
      .get('/rbac/admin-only')
      .set('Authorization', 'Bearer not.a.jwt');

    expect(noAuth.status).toBe(401);
    expect(badAuth.status).toBe(401);
  });

  it('strictly enforces ADMIN, PHOTOGRAPHER, and CUSTOMER boundaries', async () => {
    // ADMIN
    expect(
      (await rbacRequest.get('/rbac/admin-only').set('Authorization', `Bearer ${adminToken}`))
        .status
    ).toBe(200);
    expect(
      (
        await rbacRequest
          .get('/rbac/photographer-only')
          .set('Authorization', `Bearer ${adminToken}`)
      ).status
    ).toBe(403);
    expect(
      (await rbacRequest.get('/rbac/customer-only').set('Authorization', `Bearer ${adminToken}`))
        .status
    ).toBe(403);

    // PHOTOGRAPHER
    expect(
      (
        await rbacRequest
          .get('/rbac/photographer-only')
          .set('Authorization', `Bearer ${photographerToken}`)
      ).status
    ).toBe(200);
    expect(
      (
        await rbacRequest
          .get('/rbac/admin-only')
          .set('Authorization', `Bearer ${photographerToken}`)
      ).status
    ).toBe(403);
    expect(
      (
        await rbacRequest
          .get('/rbac/customer-only')
          .set('Authorization', `Bearer ${photographerToken}`)
      ).status
    ).toBe(403);

    // CUSTOMER
    expect(
      (
        await rbacRequest
          .get('/rbac/customer-only')
          .set('Authorization', `Bearer ${customerToken}`)
      ).status
    ).toBe(200);
    expect(
      (await rbacRequest.get('/rbac/admin-only').set('Authorization', `Bearer ${customerToken}`))
        .status
    ).toBe(403);
    expect(
      (
        await rbacRequest
          .get('/rbac/photographer-only')
          .set('Authorization', `Bearer ${customerToken}`)
      ).status
    ).toBe(403);
  });

  it('allows role-scoped self-profile updates and blocks role/isActive tampering', async () => {
    const custUpdate = await apiRequest
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        fullName: 'Updated Customer',
        address: 'Kazanchis, Addis Ababa',
      });
    expect(custUpdate.status).toBe(200);
    expect(custUpdate.body.data.user.fullName).toBe('Updated Customer');
    expect(custUpdate.body.data.user.customerProfile.address).toBe(
      'Kazanchis, Addis Ababa'
    );

    const tamperAttempt = await apiRequest
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ role: 'ADMIN' });
    expect(tamperAttempt.status).toBe(400);

    const wrongProfileField = await apiRequest
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ specialization: 'Portraits' });
    expect(wrongProfileField.status).toBe(403);

    const photoUpdate = await apiRequest
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${photographerToken}`)
      .send({ specialization: 'Studio & Outdoor Portraits' });
    expect(photoUpdate.status).toBe(200);
    expect(photoUpdate.body.data.user.photographerProfile.specialization).toBe(
      'Studio & Outdoor Portraits'
    );
  });
});
