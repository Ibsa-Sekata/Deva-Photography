import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import supertest from 'supertest';
import { UserRole } from '@prisma/client';
import app from '../app';
import { prisma } from '../config/prisma';
import { hashPassword } from '../utils/crypto';

const request = supertest(app);

const createdEmails: string[] = [];
const createdAuditIds: bigint[] = [];

function uniqueEmail(prefix: string): string {
  const email = `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@test.psms.local`;
  createdEmails.push(email);
  return email;
}

describe('Phase 8 — Admin Audit Log Viewer', () => {
  let adminToken = '';
  let custToken = '';
  let photoToken = '';
  let adminUserId = 0n;
  let custUserId = 0n;
  let log1Id = '';
  let sensitiveLogId = '';
  let nullActorLogId = '';

  beforeAll(async () => {
    const password = 'AuditLogTest123!';
    const passwordHash = await hashPassword(password);

    const adminEmail = uniqueEmail('p8.admin');
    const custEmail = uniqueEmail('p8.cust');
    const photoEmail = uniqueEmail('p8.photo');

    const admin = await prisma.user.create({
      data: {
        fullName: 'Phase 8 Admin',
        email: adminEmail,
        passwordHash,
        role: UserRole.ADMIN,
        isActive: true,
        mustChangePassword: false,
      },
    });
    adminUserId = admin.id;

    const cust = await prisma.user.create({
      data: {
        fullName: 'Phase 8 Customer',
        email: custEmail,
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
        customerProfile: { create: {} },
      },
    });
    custUserId = cust.id;

    await prisma.user.create({
      data: {
        fullName: 'Phase 8 Photographer',
        email: photoEmail,
        passwordHash,
        role: UserRole.PHOTOGRAPHER,
        isActive: true,
        photographerProfile: { create: { specialization: 'Events' } },
      },
    });

    // Create controlled audit log entries (including raw sensitive JSON & null actor)
    const log1 = await prisma.auditLog.create({
      data: {
        userId: adminUserId,
        action: 'P8_TEST_ACTION_ALPHA',
        entityType: 'p8_bookings',
        entityId: 9001n,
        oldValues: { status: 'PENDING_APPROVAL' },
        newValues: { status: 'APPROVED', userAgent: 'Vitest-Agent/1.0' },
        ipAddress: '10.0.8.1',
        createdAt: new Date('2025-06-10T10:00:00.000Z'),
      },
    });

    const log2 = await prisma.auditLog.create({
      data: {
        userId: custUserId,
        action: 'P8_TEST_ACTION_BETA',
        entityType: 'p8_payments',
        entityId: 9002n,
        oldValues: {
          passwordHash: '$2a$10$raw_legacy_hash_should_be_redacted',
          bankCredential: 'secret-bank-pin',
        },
        newValues: {
          resetToken: 'raw-reset-token-123',
          authHeader: 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature',
          safeField: 'visible-value',
        },
        ipAddress: '10.0.8.2',
        createdAt: new Date('2025-06-11T10:00:00.000Z'),
      },
    });

    const log3 = await prisma.auditLog.create({
      data: {
        userId: null,
        action: 'P8_SYSTEM_EVENT',
        entityType: 'p8_system',
        entityId: null,
        newValues: { note: 'Orphaned or system action without actor' },
        ipAddress: null,
        createdAt: new Date('2025-06-12T10:00:00.000Z'),
      },
    });

    const log4 = await prisma.auditLog.create({
      data: {
        userId: adminUserId,
        action: 'P8_TEST_ACTION_ALPHA',
        entityType: 'p8_bookings',
        entityId: 9004n,
        newValues: { status: 'COMPLETED' },
        ipAddress: '10.0.8.4',
        createdAt: new Date('2025-06-13T10:00:00.000Z'),
      },
    });

    createdAuditIds.push(log1.id, log2.id, log3.id, log4.id);
    log1Id = log1.id.toString();
    sensitiveLogId = log2.id.toString();
    nullActorLogId = log3.id.toString();

    const [aLogin, cLogin, pLogin] = await Promise.all([
      request.post('/api/auth/login').send({ email: adminEmail, password }),
      request.post('/api/auth/login').send({ email: custEmail, password }),
      request.post('/api/auth/login').send({ email: photoEmail, password }),
    ]);

    adminToken = aLogin.body.data.token;
    custToken = cLogin.body.data.token;
    photoToken = pLogin.body.data.token;
  });

  afterAll(async () => {
    const users = await prisma.user.findMany({
      where: { email: { in: createdEmails } },
      select: { id: true },
    });
    const userIds = users.map((u) => u.id);

    if (createdAuditIds.length > 0 || userIds.length > 0) {
      await prisma.auditLog.deleteMany({
        where: {
          OR: [
            ...(createdAuditIds.length > 0 ? [{ id: { in: createdAuditIds } }] : []),
            ...(userIds.length > 0 ? [{ userId: { in: userIds } }] : []),
          ],
        },
      });
    }

    if (userIds.length > 0) {
      await prisma.customerProfile.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.photographerProfile.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }

    await prisma.$disconnect();
  });

  it('enforces ADMIN-only read access and rejects mutation requests', async () => {
    const unauthList = await request.get('/api/admin/audit-logs');
    const unauthDetail = await request.get(`/api/admin/audit-logs/${log1Id}`);
    expect(unauthList.status).toBe(401);
    expect(unauthDetail.status).toBe(401);

    const custList = await request
      .get('/api/admin/audit-logs')
      .set('Authorization', `Bearer ${custToken}`);
    const photoList = await request
      .get('/api/admin/audit-logs')
      .set('Authorization', `Bearer ${photoToken}`);
    const photoDetail = await request
      .get(`/api/admin/audit-logs/${log1Id}`)
      .set('Authorization', `Bearer ${photoToken}`);

    expect(custList.status).toBe(403);
    expect(photoList.status).toBe(403);
    expect(photoDetail.status).toBe(403);

    // Ensure no mutation endpoints exist
    const postAttempt = await request
      .post('/api/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'FAKE' });
    const patchAttempt = await request
      .patch(`/api/admin/audit-logs/${log1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'EDITED' });
    const putAttempt = await request
      .put(`/api/admin/audit-logs/${log1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'EDITED' });
    const deleteAttempt = await request
      .delete(`/api/admin/audit-logs/${log1Id}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(postAttempt.status).toBe(404);
    expect(patchAttempt.status).toBe(404);
    expect(putAttempt.status).toBe(404);
    expect(deleteAttempt.status).toBe(404);
  });

  it('lists, filters, paginates, redacts sensitive metadata, and handles null actors safely', async () => {
    // 1. Filter by date range + action + entityType + user
    const filtered = await request
      .get(
        `/api/admin/audit-logs?action=P8_TEST_ACTION_ALPHA&entityType=p8_bookings&userId=${adminUserId.toString()}&fromDate=2025-06-01&toDate=2025-06-30`
      )
      .set('Authorization', `Bearer ${adminToken}`);
    expect(filtered.status).toBe(200);
    expect(filtered.body.data.items.length).toBe(2);
    expect(filtered.body.data.items[0].actor.email).toContain('@test.psms.local');
    expect(filtered.body.data.facets.actions).toContain('P8_TEST_ACTION_ALPHA');

    // 2. Pagination across June 2025 entries (4 records total)
    const page1 = await request
      .get('/api/admin/audit-logs?fromDate=2025-06-01&toDate=2025-06-30&page=1&pageSize=2')
      .set('Authorization', `Bearer ${adminToken}`);
    const page2 = await request
      .get('/api/admin/audit-logs?fromDate=2025-06-01&toDate=2025-06-30&page=2&pageSize=2')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(page1.status).toBe(200);
    expect(page2.status).toBe(200);
    expect(page1.body.data.items.length).toBe(2);
    expect(page2.body.data.items.length).toBe(2);
    expect(page1.body.data.pagination.total).toBe(4);
    expect(page1.body.data.pagination.totalPages).toBe(2);
    expect(page1.body.data.items[0].id).not.toBe(page2.body.data.items[0].id);

    // 3. Detail retrieval + userAgent extraction
    const detail1 = await request
      .get(`/api/admin/audit-logs/${log1Id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(detail1.status).toBe(200);
    expect(detail1.body.data.auditLog.id).toBe(log1Id);
    expect(detail1.body.data.auditLog.userAgent).toBe('Vitest-Agent/1.0');
    expect(detail1.body.data.auditLog.ipAddress).toBe('10.0.8.1');

    // 4. Sensitive metadata redaction on read
    const sensitiveDetail = await request
      .get(`/api/admin/audit-logs/${sensitiveLogId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(sensitiveDetail.status).toBe(200);
    const sLog = sensitiveDetail.body.data.auditLog;
    expect(sLog.oldValues.passwordHash).toBe('[REDACTED]');
    expect(sLog.oldValues.bankCredential).toBe('[REDACTED]');
    expect(sLog.newValues.resetToken).toBe('[REDACTED]');
    expect(sLog.newValues.authHeader).toBe('[REDACTED]');
    expect(sLog.newValues.safeField).toBe('visible-value');
    expect(JSON.stringify(sLog)).not.toContain('raw_legacy_hash');
    expect(JSON.stringify(sLog)).not.toContain('raw-reset-token');
    expect(JSON.stringify(sLog)).not.toContain('secret-bank-pin');

    // 5. Missing/null actor handled safely without error
    const nullActorDetail = await request
      .get(`/api/admin/audit-logs/${nullActorLogId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(nullActorDetail.status).toBe(200);
    expect(nullActorDetail.body.data.auditLog.actor).toBeNull();
    expect(nullActorDetail.body.data.auditLog.userId).toBeNull();

    // 6. Search text works on IP / action
    const searchRes = await request
      .get('/api/admin/audit-logs?search=10.0.8.2')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.items.some((x: any) => x.id === sensitiveLogId)).toBe(true);
  });
});
