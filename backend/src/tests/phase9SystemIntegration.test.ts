import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import supertest from 'supertest';
import { UserRole } from '@prisma/client';
import app from '../app';
import { prisma } from '../config/prisma';
import { hashPassword } from '../utils/crypto';
import { removePrivateFile } from '../utils/upload';

const request = supertest(app);

const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

const VALID_PDF_BUFFER = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n', 'utf8');

const createdEmails: string[] = [];
const uploadedFiles: string[] = [];
let createdServiceId: bigint | null = null;
let createdPackageId: bigint | null = null;
let createdBookingId: bigint | null = null;

function uniqueEmail(prefix: string): string {
  const email = `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@test.psms.local`;
  createdEmails.push(email);
  return email;
}

describe('Phase 9 — Full System Lifecycle, File Upload Hardening & Security Headers', () => {
  let adminToken = '';
  let custAToken = '';
  let custBToken = '';
  let photo1Token = '';
  let photo2Token = '';
  let photo1ProfileId = '';
  let photo2ProfileId = '';

  beforeAll(async () => {
    const password = 'Phase9System123!';
    const passwordHash = await hashPassword(password);

    const adminEmail = uniqueEmail('p9.admin');
    const custAEmail = uniqueEmail('p9.custa');
    const custBEmail = uniqueEmail('p9.custb');
    const photo1Email = uniqueEmail('p9.photo1');
    const photo2Email = uniqueEmail('p9.photo2');

    await prisma.user.create({
      data: {
        fullName: 'Phase 9 Admin',
        email: adminEmail,
        passwordHash,
        role: UserRole.ADMIN,
        isActive: true,
        mustChangePassword: false,
      },
    });

    await prisma.user.create({
      data: {
        fullName: 'Phase 9 Customer A',
        email: custAEmail,
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
        customerProfile: { create: {} },
      },
    });

    await prisma.user.create({
      data: {
        fullName: 'Phase 9 Customer B',
        email: custBEmail,
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
        customerProfile: { create: {} },
      },
    });

    const p1 = await prisma.user.create({
      data: {
        fullName: 'Phase 9 Photographer 1',
        email: photo1Email,
        passwordHash,
        role: UserRole.PHOTOGRAPHER,
        isActive: true,
        photographerProfile: { create: { specialization: 'Weddings' } },
      },
      include: { photographerProfile: true },
    });
    photo1ProfileId = p1.photographerProfile!.id.toString();

    const p2 = await prisma.user.create({
      data: {
        fullName: 'Phase 9 Photographer 2',
        email: photo2Email,
        passwordHash,
        role: UserRole.PHOTOGRAPHER,
        isActive: true,
        photographerProfile: { create: { specialization: 'Studio' } },
      },
      include: { photographerProfile: true },
    });
    photo2ProfileId = p2.photographerProfile!.id.toString();

    const service = await prisma.service.create({
      data: {
        name: `Phase9 Studio Service ${Date.now()}`,
        basePrice: 8000,
        durationMinutes: 120,
        isActive: true,
      },
    });
    createdServiceId = service.id;

    const pkg = await prisma.servicePackage.create({
      data: {
        serviceId: service.id,
        name: `Phase9 Gold Package ${Date.now()}`,
        price: 8000,
        includedPhotos: 25,
        durationMinutes: 120,
        isActive: true,
      },
    });
    createdPackageId = pkg.id;

    const [aLogin, caLogin, cbLogin, p1Login, p2Login] = await Promise.all([
      request.post('/api/auth/login').send({ email: adminEmail, password }),
      request.post('/api/auth/login').send({ email: custAEmail, password }),
      request.post('/api/auth/login').send({ email: custBEmail, password }),
      request.post('/api/auth/login').send({ email: photo1Email, password }),
      request.post('/api/auth/login').send({ email: photo2Email, password }),
    ]);

    adminToken = aLogin.body.data.token;
    custAToken = caLogin.body.data.token;
    custBToken = cbLogin.body.data.token;
    photo1Token = p1Login.body.data.token;
    photo2Token = p2Login.body.data.token;
  });

  afterAll(async () => {
    for (const rel of uploadedFiles) {
      await removePrivateFile(rel);
    }

    if (createdBookingId) {
      const jobs = await prisma.photographyJob.findMany({
        where: { bookingId: createdBookingId },
        select: { id: true },
      });
      const jobIds = jobs.map((j) => j.id);
      if (jobIds.length > 0) {
        const photos = await prisma.photoAsset.findMany({
          where: { jobId: { in: jobIds } },
          select: { id: true, filePath: true },
        });
        for (const p of photos) await removePrivateFile(p.filePath);
        const photoIds = photos.map((p) => p.id);
        if (photoIds.length > 0) {
          await prisma.photoVersion.deleteMany({ where: { photoAssetId: { in: photoIds } } });
          await prisma.revisionRequest.deleteMany({ where: { photoAssetId: { in: photoIds } } });
          await prisma.photoSelection.deleteMany({ where: { photoAssetId: { in: photoIds } } });
          await prisma.photoAsset.deleteMany({ where: { id: { in: photoIds } } });
        }
        await prisma.gallery.deleteMany({ where: { jobId: { in: jobIds } } });
        await prisma.jobAssignment.deleteMany({ where: { jobId: { in: jobIds } } });
        await prisma.photographyJob.deleteMany({ where: { id: { in: jobIds } } });
      }

      const invoices = await prisma.invoice.findMany({
        where: { bookingId: createdBookingId },
        select: { id: true },
      });
      const invoiceIds = invoices.map((i) => i.id);
      if (invoiceIds.length > 0) {
        const payments = await prisma.payment.findMany({
          where: { invoiceId: { in: invoiceIds } },
          select: { id: true },
        });
        const paymentIds = payments.map((p) => p.id);
        if (paymentIds.length > 0) {
          const receipts = await prisma.paymentReceipt.findMany({
            where: { paymentId: { in: paymentIds } },
            select: { filePath: true },
          });
          for (const r of receipts) await removePrivateFile(r.filePath);
          await prisma.paymentVerificationEvent.deleteMany({
            where: { paymentId: { in: paymentIds } },
          });
          await prisma.paymentReceipt.deleteMany({ where: { paymentId: { in: paymentIds } } });
          await prisma.payment.deleteMany({ where: { id: { in: paymentIds } } });
        }
        await prisma.invoice.deleteMany({ where: { id: { in: invoiceIds } } });
      }

      await prisma.feedback.deleteMany({ where: { bookingId: createdBookingId } });
      await prisma.contract.deleteMany({ where: { bookingId: createdBookingId } });
      await prisma.booking.deleteMany({ where: { id: createdBookingId } });
    }

    if (createdPackageId) {
      await prisma.servicePackage.deleteMany({ where: { id: createdPackageId } });
    }
    if (createdServiceId) {
      await prisma.service.deleteMany({ where: { id: createdServiceId } });
    }

    const users = await prisma.user.findMany({
      where: { email: { in: createdEmails } },
      select: { id: true },
    });
    const userIds = users.map((u) => u.id);
    if (userIds.length > 0) {
      await prisma.notification.deleteMany({
        where: {
          OR: [
            { userId: { in: userIds } },
            ...(createdBookingId ? [{ relatedEntityId: createdBookingId }] : []),
          ],
        },
      });
      await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.customerProfile.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.photographerProfile.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }

    await prisma.$disconnect();
  });

  it('verifies Helmet security headers, CORS headers, and complete STANDARD booking lifecycle with upload limits', async () => {
    // 1. Helmet & CORS verification
    const healthRes = await request
      .get('/api/health')
      .set('Origin', 'http://localhost:5173');
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers['x-content-type-options']).toBe('nosniff');
    expect(healthRes.headers['access-control-allow-origin']).toBe('http://localhost:5173');

    // 2. Customer A submits STANDARD booking -> PENDING_APPROVAL
    const bkRes = await request
      .post('/api/bookings')
      .set('Authorization', `Bearer ${custAToken}`)
      .send({
        serviceId: createdServiceId!.toString(),
        packageId: createdPackageId!.toString(),
        requestedDate: '2027-06-15',
        bookingType: 'STANDARD',
        submitImmediately: true,
      });
    expect(bkRes.status).toBe(201);
    const bookingId = bkRes.body.data.booking.id as string;
    createdBookingId = BigInt(bookingId);
    expect(bkRes.body.data.booking.status).toBe('PENDING_APPROVAL');

    // 3. Admin approves -> APPROVED (explicitly NOT CONFIRMED)
    const approveRes = await request
      .patch(`/api/admin/bookings/${bookingId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.booking.status).toBe('APPROVED');

    // 4. Contract + Invoice (8000 ETB)
    const contractRes = await request
      .post(`/api/admin/bookings/${bookingId}/contract`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        contractText: 'Phase 9 standard photography agreement.',
        sendImmediately: true,
      });
    expect(contractRes.status).toBe(201);
    const acceptContract = await request
      .post(`/api/contracts/${contractRes.body.data.contract.id}/respond`)
      .set('Authorization', `Bearer ${custAToken}`)
      .send({ decision: 'ACCEPT' });
    expect(acceptContract.status).toBe(200);

    const invRes = await request
      .post(`/api/admin/bookings/${bookingId}/invoices`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ subtotal: 8000, issueImmediately: true });
    expect(invRes.status).toBe(201);
    const invoiceId = invRes.body.data.invoice.id as string;

    // 5. Oversized receipt (> 10 MB studio limit) rejected cleanly with 400 INVALID_FILE_SIZE
    const settings = await prisma.studioSetting.findFirst({ orderBy: { id: 'asc' } });
    const limitMb = settings?.maxReceiptSizeMb ?? 10;
    const oversizedBuf = Buffer.concat([
      VALID_PNG_BUFFER,
      Buffer.alloc(limitMb * 1024 * 1024 + 1024),
    ]);
    const oversizedUpload = await request
      .post(`/api/invoices/${invoiceId}/payments`)
      .set('Authorization', `Bearer ${custAToken}`)
      .field('amount', '3000')
      .field('bankName', 'CBE')
      .field('transactionReference', `P9-OVERSIZE-${Date.now()}`)
      .field('transferDate', '2026-12-04')
      .attach('receipt', oversizedBuf, 'too_large.png');
    expect(oversizedUpload.status).toBe(400);
    expect(oversizedUpload.body.code).toBe('INVALID_FILE_SIZE');

    // 6. Deposit (3000) & Final installment (5000 PDF) -> CONFIRMED & PAID
    const pay1Res = await request
      .post(`/api/invoices/${invoiceId}/payments`)
      .set('Authorization', `Bearer ${custAToken}`)
      .field('amount', '3000')
      .field('bankName', 'CBE')
      .field('transactionReference', `P9-TX-${Date.now()}-1`)
      .field('transferDate', '2026-12-04')
      .attach('receipt', VALID_PNG_BUFFER, 'p9_dep.png');
    expect(pay1Res.status).toBe(201);
    uploadedFiles.push(pay1Res.body.data.payment.receipts[0].filePath);

    const approve1 = await request
      .post(`/api/admin/payments/${pay1Res.body.data.payment.id}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVED', bankChecked: true });
    expect(approve1.status).toBe(200);
    expect(approve1.body.data.invoice.status).toBe('PARTIALLY_PAID');

    const confirmRes = await request
      .patch(`/api/admin/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ waiveDeposit: false });
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.data.booking.status).toBe('CONFIRMED');

    const pay2Res = await request
      .post(`/api/invoices/${invoiceId}/payments`)
      .set('Authorization', `Bearer ${custAToken}`)
      .field('amount', '5000')
      .field('bankName', 'CBE')
      .field('transactionReference', `P9-TX-${Date.now()}-2`)
      .field('transferDate', '2026-12-04')
      .attach('receipt', VALID_PDF_BUFFER, 'p9_final.pdf');
    expect(pay2Res.status).toBe(201);
    uploadedFiles.push(pay2Res.body.data.payment.receipts[0].filePath);

    const approve2 = await request
      .post(`/api/admin/payments/${pay2Res.body.data.payment.id}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVED', bankChecked: true });
    expect(approve2.status).toBe(200);
    expect(approve2.body.data.invoice.status).toBe('PAID');

    // 7. Job creation, 1-active-photographer rule, spoofed photo rejection, gallery & feedback
    const jobRes = await request
      .post(`/api/admin/bookings/${bookingId}/job`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ photographerProfileId: photo1ProfileId });
    expect(jobRes.status).toBe(201);
    const jobId = jobRes.body.data.job.id as string;

    const dupAssign = await request
      .post(`/api/admin/jobs/${jobId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ photographerProfileId: photo2ProfileId, replaceExisting: false });
    expect(dupAssign.status).toBe(409);

    // Spoofed executable/text photo upload rejected
    const badPhoto = await request
      .post(`/api/jobs/${jobId}/photos`)
      .set('Authorization', `Bearer ${photo1Token}`)
      .field('assetType', 'PREVIEW')
      .attach('photo', Buffer.from('MZ_FAKE_EXECUTABLE'), 'malware.jpg');
    expect(badPhoto.status).toBe(400);
    expect(badPhoto.body.code).toBe('INVALID_FILE_TYPE');

    // Photographer 1 uploads ORIGINAL, PREVIEW, and FINAL
    const upOrig = await request
      .post(`/api/jobs/${jobId}/photos`)
      .set('Authorization', `Bearer ${photo1Token}`)
      .field('assetType', 'ORIGINAL')
      .attach('photo', VALID_PNG_BUFFER, 'orig.png');
    const upPrev = await request
      .post(`/api/jobs/${jobId}/photos`)
      .set('Authorization', `Bearer ${photo1Token}`)
      .field('assetType', 'PREVIEW')
      .attach('photo', VALID_PNG_BUFFER, 'prev.png');
    const upFin = await request
      .post(`/api/jobs/${jobId}/photos`)
      .set('Authorization', `Bearer ${photo1Token}`)
      .field('assetType', 'FINAL')
      .attach('photo', VALID_PNG_BUFFER, 'fin.png');
    expect(upOrig.status).toBe(201);
    expect(upPrev.status).toBe(201);
    expect(upFin.status).toBe(201);
    uploadedFiles.push(
      upOrig.body.data.asset.filePath,
      upPrev.body.data.asset.filePath,
      upFin.body.data.asset.filePath
    );

    // Customer A cannot download ORIGINAL even after publish
    await request
      .patch(`/api/admin/jobs/${jobId}/gallery/publish`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ mode: 'PREVIEW' });

    const custOrigAttempt = await request
      .get(`/api/photos/${upOrig.body.data.asset.id}/download`)
      .set('Authorization', `Bearer ${custAToken}`);
    expect(custOrigAttempt.status).toBe(403);

    // Customer B cannot download Customer A's final after publish
    const pubFinal = await request
      .patch(`/api/admin/jobs/${jobId}/gallery/publish`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ mode: 'FINAL' });
    expect(pubFinal.status).toBe(200);

    const custBFinal = await request
      .get(`/api/photos/${upFin.body.data.asset.id}/download`)
      .set('Authorization', `Bearer ${custBToken}`);
    expect(custBFinal.status).toBe(403);

    const custAFinal = await request
      .get(`/api/photos/${upFin.body.data.asset.id}/download`)
      .set('Authorization', `Bearer ${custAToken}`);
    expect(custAFinal.status).toBe(200);

    // Booking is now COMPLETED -> Customer A submits 5-star feedback -> Audit logs exist
    const fbRes = await request
      .post('/api/feedback')
      .set('Authorization', `Bearer ${custAToken}`)
      .send({
        bookingId,
        rating: 5,
        comment: 'Complete standard booking lifecycle worked seamlessly!',
      });
    expect(fbRes.status).toBe(201);

    const auditCheck = await request
      .get(`/api/admin/audit-logs?entityType=feedback&entityId=${fbRes.body.data.feedback.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(auditCheck.status).toBe(200);
    expect(auditCheck.body.data.items.length).toBeGreaterThanOrEqual(1);
  });
});
