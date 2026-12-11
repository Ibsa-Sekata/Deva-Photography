import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import supertest from 'supertest';
import { UserRole } from '@prisma/client';
import app from '../app';
import { prisma } from '../config/prisma';
import { hashPassword } from '../utils/crypto';
import { removePrivateFile, extractLandingMediaRelativePath } from '../utils/upload';

const request = supertest(app);

// Valid 1x1 RGB PNG binary buffer (real PNG header, IHDR 1x1, IDAT, IEND)
const VALID_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c4944415408d763f8cfc000000301010018dd8db00000000049454e44ae426082',
  'hex'
);

// Second distinct 2x2 valid PNG buffer so image replacement yields a different file URL
const VALID_PNG_BUFFER_ALT = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000002000000020802000000fdd49a73000000144944415408d763f8cfc0c0c0f09f8181010007be02ff0a6a3b960000000049454e44ae426082',
  'hex'
);

const createdEmails: string[] = [];
const createdServiceIds: bigint[] = [];
const createdPortfolioIds: bigint[] = [];
const uploadedRelativePaths: string[] = [];

function uniqueEmail(prefix: string): string {
  const email = `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@test.psms.local`;
  createdEmails.push(email);
  return email;
}

describe('Admin Landing Page Images — Portfolio & Service Images', () => {
  let adminToken = '';
  let customerToken = '';
  let testServiceId = '';

  beforeAll(async () => {
    const password = 'LandingImgTest123!';
    const passwordHash = await hashPassword(password);

    const adminEmail = uniqueEmail('landingimg.admin');
    const customerEmail = uniqueEmail('landingimg.cust');

    await prisma.user.create({
      data: {
        fullName: 'Landing Content Admin',
        email: adminEmail,
        passwordHash,
        role: UserRole.ADMIN,
        isActive: true,
        mustChangePassword: false,
      },
    });

    await prisma.user.create({
      data: {
        fullName: 'Landing Content Customer',
        email: customerEmail,
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
        customerProfile: { create: {} },
      },
    });

    const service = await prisma.service.create({
      data: {
        name: `Editorial Test Service ${Date.now()}`,
        description: 'Preserved description during image updates',
        basePrice: 8500,
        durationMinutes: 90,
        isActive: true,
      },
    });
    createdServiceIds.push(service.id);
    testServiceId = service.id.toString();

    const [aRes, cRes] = await Promise.all([
      request.post('/api/auth/login').send({ email: adminEmail, password }),
      request.post('/api/auth/login').send({ email: customerEmail, password }),
    ]);

    adminToken = aRes.body.data.token;
    customerToken = cRes.body.data.token;
  });

  afterAll(async () => {
    for (const relPath of uploadedRelativePaths) {
      await removePrivateFile(relPath).catch(() => undefined);
    }

    if (createdPortfolioIds.length > 0) {
      await prisma.portfolioItem.deleteMany({
        where: { id: { in: createdPortfolioIds } },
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

  it('blocks unauthenticated and CUSTOMER requests to Admin landing image endpoints', async () => {
    const unauthPortfolio = await request.get('/api/admin/landing/portfolio');
    expect(unauthPortfolio.status).toBe(401);

    const custList = await request
      .get('/api/admin/landing/portfolio')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custList.status).toBe(403);

    const custCreate = await request
      .post('/api/admin/landing/portfolio')
      .set('Authorization', `Bearer ${customerToken}`)
      .field('title', 'Unauthorized Upload')
      .field('category', 'Studio')
      .attach('image', VALID_PNG_BUFFER, { filename: 'test.png', contentType: 'image/png' });
    expect(custCreate.status).toBe(403);

    const custServiceImg = await request
      .post(`/api/admin/services/${testServiceId}/image`)
      .set('Authorization', `Bearer ${customerToken}`)
      .attach('image', VALID_PNG_BUFFER, { filename: 'svc.png', contentType: 'image/png' });
    expect(custServiceImg.status).toBe(403);

    const custServiceRemove = await request
      .delete(`/api/admin/services/${testServiceId}/image`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custServiceRemove.status).toBe(403);
  });

  it('rejects spoofed non-image files uploaded as PNG', async () => {
    const fakeExe = Buffer.from('MZ\x90\x00\x03\x00\x00\x00This is not a PNG image payload', 'utf8');

    const res = await request
      .post('/api/admin/landing/portfolio')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'Spoofed File')
      .field('category', 'Studio')
      .attach('image', fakeExe, { filename: 'malware.png', contentType: 'image/png' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('allows ADMIN to upload, edit, deactivate, replace, reorder, and delete portfolio images', async () => {
    // 1. Create two portfolio items
    const createA = await request
      .post('/api/admin/landing/portfolio')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'Portfolio Test Alpha')
      .field('subtitle', 'Editorial Light Study')
      .field('category', 'Studio')
      .field('naturalOrientation', 'portrait')
      .attach('image', VALID_PNG_BUFFER, { filename: 'alpha.png', contentType: 'image/png' });

    expect(createA.status).toBe(201);
    const itemA = createA.body.data.item;
    createdPortfolioIds.push(BigInt(itemA.id));
    const relA1 = extractLandingMediaRelativePath(itemA.imageUrl);
    if (relA1) uploadedRelativePaths.push(relA1);

    const createB = await request
      .post('/api/admin/landing/portfolio')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('title', 'Portfolio Test Beta')
      .field('category', 'Portraits')
      .attach('image', VALID_PNG_BUFFER, { filename: 'beta.png', contentType: 'image/png' });

    expect(createB.status).toBe(201);
    const itemB = createB.body.data.item;
    createdPortfolioIds.push(BigInt(itemB.id));
    const relB = extractLandingMediaRelativePath(itemB.imageUrl);
    if (relB) uploadedRelativePaths.push(relB);

    // Public media serving succeeds cleanly with nosniff header
    const mediaRes = await request.get(itemA.imageUrl);
    expect(mediaRes.status).toBe(200);
    expect(mediaRes.headers['x-content-type-options']).toBe('nosniff');
    expect(mediaRes.headers['content-type']).toMatch(/^image\//);

    // 2. Public landing includes both active portfolio items
    const pub1 = await request.get('/api/public/landing');
    expect(pub1.status).toBe(200);
    const ids1 = (pub1.body.data.portfolio as Array<{ id: string }>).map((p) => p.id);
    expect(ids1).toContain(itemA.id);
    expect(ids1).toContain(itemB.id);

    // 3. Deactivate item A and update metadata -> hidden on public landing, kept in DB & admin list
    const patchHide = await request
      .patch(`/api/admin/landing/portfolio/${itemA.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Portfolio Test Alpha Updated',
        subtitle: 'Refined Studio Study',
        isActive: false,
      });
    expect(patchHide.status).toBe(200);
    expect(patchHide.body.data.item.title).toBe('Portfolio Test Alpha Updated');
    expect(patchHide.body.data.item.isActive).toBe(false);

    const pubHidden = await request.get('/api/public/landing');
    const hiddenIds = (pubHidden.body.data.portfolio as Array<{ id: string }>).map((p) => p.id);
    expect(hiddenIds).not.toContain(itemA.id);
    expect(hiddenIds).toContain(itemB.id);

    // Reactivate item A
    const patchShow = await request
      .patch(`/api/admin/landing/portfolio/${itemA.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: true });
    expect(patchShow.status).toBe(200);

    // 4. Replace image of item A cleanly
    const replaceRes = await request
      .post(`/api/admin/landing/portfolio/${itemA.id}/image`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('image', VALID_PNG_BUFFER_ALT, {
        filename: 'alpha-v2.png',
        contentType: 'image/png',
      });
    expect(replaceRes.status).toBe(200);
    const updatedImageUrl = replaceRes.body.data.item.imageUrl as string;
    expect(updatedImageUrl).not.toBe(itemA.imageUrl);
    const relA2 = extractLandingMediaRelativePath(updatedImageUrl);
    if (relA2) uploadedRelativePaths.push(relA2);

    const mediaResV2 = await request.get(updatedImageUrl);
    expect(mediaResV2.status).toBe(200);

    // 5. Reorder full admin list so Beta precedes Alpha, verify public landing reflects order
    const adminListRes = await request
      .get('/api/admin/landing/portfolio')
      .set('Authorization', `Bearer ${adminToken}`);
    const currentIds = (adminListRes.body.data.items as Array<{ id: string }>).map((p) => p.id);
    const reordered = currentIds.filter((id) => id !== itemA.id && id !== itemB.id);
    reordered.push(itemB.id, itemA.id);

    const reorderRes = await request
      .patch('/api/admin/landing/portfolio/reorder')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ orderedIds: reordered });
    expect(reorderRes.status).toBe(200);

    const pubReordered = await request.get('/api/public/landing');
    const pubIds = (pubReordered.body.data.portfolio as Array<{ id: string }>).map((p) => p.id);
    expect(pubIds.indexOf(itemB.id)).toBeLessThan(pubIds.indexOf(itemA.id));

    // 6. Delete both synthetic items cleanly
    const delA = await request
      .delete(`/api/admin/landing/portfolio/${itemA.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delA.status).toBe(200);

    const delB = await request
      .delete(`/api/admin/landing/portfolio/${itemB.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delB.status).toBe(200);

    const pubAfterDelete = await request.get('/api/public/landing');
    const afterIds = (pubAfterDelete.body.data.portfolio as Array<{ id: string }>).map((p) => p.id);
    expect(afterIds).not.toContain(itemA.id);
    expect(afterIds).not.toContain(itemB.id);
  });

  it('allows ADMIN to upload, replace, and remove a service image without altering service fields', async () => {
    const originalService = await prisma.service.findUnique({
      where: { id: BigInt(testServiceId) },
    });

    const upload1 = await request
      .post(`/api/admin/services/${testServiceId}/image`)
      .set('Authorization', `Bearer ${adminToken}`)
      .field('imageAlt', 'Custom bridal service cover')
      .attach('image', VALID_PNG_BUFFER, { filename: 'svc-1.png', contentType: 'image/png' });

    expect(upload1.status).toBe(200);
    const svc1 = upload1.body.data.service;
    expect(svc1.name).toBe(originalService!.name);
    expect(svc1.description).toBe(originalService!.description);
    expect(svc1.basePrice).toBe('8500');
    expect(svc1.isActive).toBe(true);
    expect(svc1.imageAlt).toBe('Custom bridal service cover');
    expect(svc1.imageUrl).toMatch(/^\/api\/public\/media\/landing\/services\//);

    const rel1 = extractLandingMediaRelativePath(svc1.imageUrl);
    if (rel1) uploadedRelativePaths.push(rel1);

    // Public landing reflects service image
    const pub = await request.get('/api/public/landing');
    const pubService = (pub.body.data.services as Array<{ id: string; imageUrl: string | null; imageAlt: string | null }>)
      .find((s) => s.id === testServiceId);
    expect(pubService?.imageUrl).toBe(svc1.imageUrl);
    expect(pubService?.imageAlt).toBe('Custom bridal service cover');

    // Public media serves service image
    const mediaRes = await request.get(svc1.imageUrl);
    expect(mediaRes.status).toBe(200);

    // Remove service image restores null cleanly while preserving service record
    const removeRes = await request
      .delete(`/api/admin/services/${testServiceId}/image`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(removeRes.status).toBe(200);
    expect(removeRes.body.data.service.imageUrl).toBeNull();
    expect(removeRes.body.data.service.name).toBe(originalService!.name);
  });
});
