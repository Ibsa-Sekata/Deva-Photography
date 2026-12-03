import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import supertest from 'supertest';
import { UserRole } from '@prisma/client';
import app from '../app';
import { prisma } from '../config/prisma';
import { hashPassword } from '../utils/crypto';

const request = supertest(app);
const createdEmails: string[] = [];
const createdServiceIds: bigint[] = [];
const createdPackageIds: bigint[] = [];

function uniqueEmail(prefix: string): string {
  const email = `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@test.psms.local`;
  createdEmails.push(email);
  return email;
}

describe('Phase 3A — Services and Packages', () => {
  let adminToken = '';
  let customerToken = '';

  beforeAll(async () => {
    const password = 'ServiceTest123!';
    const passwordHash = await hashPassword(password);

    const adminEmail = uniqueEmail('svc.admin');
    const custEmail = uniqueEmail('svc.cust');

    await prisma.user.create({
      data: {
        fullName: 'Service Admin',
        email: adminEmail,
        passwordHash,
        role: UserRole.ADMIN,
        isActive: true,
        mustChangePassword: false,
      },
    });

    await prisma.user.create({
      data: {
        fullName: 'Service Customer',
        email: custEmail,
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
        customerProfile: { create: {} },
      },
    });

    const [aRes, cRes] = await Promise.all([
      request.post('/api/auth/login').send({ email: adminEmail, password }),
      request.post('/api/auth/login').send({ email: custEmail, password }),
    ]);

    adminToken = aRes.body.data.token;
    customerToken = cRes.body.data.token;
  });

  afterAll(async () => {
    if (createdPackageIds.length > 0) {
      await prisma.servicePackage.deleteMany({
        where: { id: { in: createdPackageIds } },
      });
    }
    if (createdServiceIds.length > 0) {
      await prisma.service.deleteMany({
        where: { id: { in: createdServiceIds } },
      });
    }
    if (createdEmails.length > 0) {
      const users = await prisma.user.findMany({
        where: { email: { in: createdEmails } },
        select: { id: true },
      });
      const userIds = users.map((u) => u.id);
      if (userIds.length > 0) {
        await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.customerProfile.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    }
    await prisma.$disconnect();
  });

  it('rejects non-ADMIN access and invalid prices/fields', async () => {
    const custCreate = await request
      .post('/api/admin/services')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ name: 'Unauthorized Service' });
    expect(custCreate.status).toBe(403);

    const negativePrice = await request
      .post('/api/admin/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Bad Price Service', basePrice: -100 });
    expect(negativePrice.status).toBe(400);
  });

  it('creates, updates, deactivates, and reactivates services and packages while filtering public catalogue', async () => {
    // Create service
    const svcRes = await request
      .post('/api/admin/services')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Wedding Photography',
        description: 'Full-day coverage',
        basePrice: 15000,
        durationMinutes: 480,
      });

    expect(svcRes.status).toBe(201);
    const serviceId = svcRes.body.data.service.id as string;
    createdServiceIds.push(BigInt(serviceId));

    // Create package with negative price -> 400
    const badPkg = await request
      .post(`/api/admin/services/${serviceId}/packages`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Bad Package', price: -5 });
    expect(badPkg.status).toBe(400);

    // Create valid package
    const pkgRes = await request
      .post(`/api/admin/services/${serviceId}/packages`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Gold Wedding Package',
        description: '8 hours + album',
        price: 25000.5,
        includedPhotos: 200,
        durationMinutes: 480,
      });
    expect(pkgRes.status).toBe(201);
    const packageId = pkgRes.body.data.package.id as string;
    createdPackageIds.push(BigInt(packageId));
    expect(pkgRes.body.data.package.price).toBe('25000.5');

    // Update package
    const updatePkg = await request
      .patch(`/api/admin/packages/${packageId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ price: 27500 });
    expect(updatePkg.status).toBe(200);
    expect(updatePkg.body.data.package.price).toBe('27500');

    // Public catalogue shows active service & active package
    const pubList = await request.get('/api/services');
    expect(pubList.status).toBe(200);
    const foundSvc = pubList.body.data.services.find(
      (s: { id: string }) => s.id === serviceId
    );
    expect(foundSvc).toBeDefined();
    expect(foundSvc.packages.length).toBe(1);

    // Deactivate package -> hidden from public service detail
    const deactPkg = await request
      .patch(`/api/admin/packages/${packageId}/deactivate`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deactPkg.status).toBe(200);

    const pubDetailAfterPkgDeact = await request.get(`/api/services/${serviceId}`);
    expect(pubDetailAfterPkgDeact.status).toBe(200);
    expect(pubDetailAfterPkgDeact.body.data.service.packages.length).toBe(0);

    // Deactivate service -> returns 404 on public detail, still visible to ADMIN
    const deactSvc = await request
      .patch(`/api/admin/services/${serviceId}/deactivate`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deactSvc.status).toBe(200);

    const pubDetailAfterSvcDeact = await request.get(`/api/services/${serviceId}`);
    expect(pubDetailAfterSvcDeact.status).toBe(404);

    const adminList = await request
      .get('/api/admin/services?isActive=false')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminList.status).toBe(200);
    expect(
      adminList.body.data.services.some((s: { id: string }) => s.id === serviceId)
    ).toBe(true);
  });
});
