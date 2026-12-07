import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import supertest from 'supertest';
import { BookingStatus, BookingType, UserRole } from '@prisma/client';
import app from '../app';
import { prisma } from '../config/prisma';
import { hashPassword } from '../utils/crypto';
import { generateReferenceCode } from '../utils/refCode';
import { removePrivateFile } from '../utils/upload';

const request = supertest(app);

const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

const createdEmails: string[] = [];
const uploadedPhotoPaths: string[] = [];
let createdServiceId: bigint | null = null;
let createdBookingId: bigint | null = null;

function uniqueEmail(prefix: string): string {
  const email = `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@test.psms.local`;
  createdEmails.push(email);
  return email;
}

describe('Phase 3B — Photography Jobs, Assignments, Galleries & Customer Review', () => {
  let adminToken = '';
  let custAToken = '';
  let custBToken = '';
  let photo1Token = '';
  let photo2Token = '';
  let photo1ProfileId = '';
  let photo2ProfileId = '';
  let confirmedBookingId = '';

  beforeAll(async () => {
    const password = 'JobGallery123!';
    const passwordHash = await hashPassword(password);

    const adminEmail = uniqueEmail('jg.admin');
    const custAEmail = uniqueEmail('jg.custa');
    const custBEmail = uniqueEmail('jg.custb');
    const photo1Email = uniqueEmail('jg.photo1');
    const photo2Email = uniqueEmail('jg.photo2');

    await prisma.user.create({
      data: {
        fullName: 'JG Admin',
        email: adminEmail,
        passwordHash,
        role: UserRole.ADMIN,
        isActive: true,
        mustChangePassword: false,
      },
    });

    const custA = await prisma.user.create({
      data: {
        fullName: 'JG Customer A',
        email: custAEmail,
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
        customerProfile: { create: {} },
      },
      include: { customerProfile: true },
    });

    await prisma.user.create({
      data: {
        fullName: 'JG Customer B',
        email: custBEmail,
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
        customerProfile: { create: {} },
      },
    });

    const photo1 = await prisma.user.create({
      data: {
        fullName: 'JG Photographer 1',
        email: photo1Email,
        passwordHash,
        role: UserRole.PHOTOGRAPHER,
        isActive: true,
        photographerProfile: { create: { specialization: 'Portraits' } },
      },
      include: { photographerProfile: true },
    });
    photo1ProfileId = photo1.photographerProfile!.id.toString();

    const photo2 = await prisma.user.create({
      data: {
        fullName: 'JG Photographer 2',
        email: photo2Email,
        passwordHash,
        role: UserRole.PHOTOGRAPHER,
        isActive: true,
        photographerProfile: { create: { specialization: 'Weddings' } },
      },
      include: { photographerProfile: true },
    });
    photo2ProfileId = photo2.photographerProfile!.id.toString();

    const service = await prisma.service.create({
      data: { name: 'Studio Portrait', isActive: true },
    });
    createdServiceId = service.id;

    const booking = await prisma.booking.create({
      data: {
        bookingNumber: generateReferenceCode('BK'),
        customerId: custA.customerProfile!.id,
        serviceId: service.id,
        requestedDate: new Date('2027-02-01T00:00:00.000Z'),
        bookingType: BookingType.STANDARD,
        status: BookingStatus.CONFIRMED,
      },
    });
    createdBookingId = booking.id;
    confirmedBookingId = booking.id.toString();

    const [aRes, caRes, cbRes, p1Res, p2Res] = await Promise.all([
      request.post('/api/auth/login').send({ email: adminEmail, password }),
      request.post('/api/auth/login').send({ email: custAEmail, password }),
      request.post('/api/auth/login').send({ email: custBEmail, password }),
      request.post('/api/auth/login').send({ email: photo1Email, password }),
      request.post('/api/auth/login').send({ email: photo2Email, password }),
    ]);

    adminToken = aRes.body.data.token;
    custAToken = caRes.body.data.token;
    custBToken = cbRes.body.data.token;
    photo1Token = p1Res.body.data.token;
    photo2Token = p2Res.body.data.token;
  });

  afterAll(async () => {
    for (const rel of uploadedPhotoPaths) {
      await removePrivateFile(rel);
    }

    if (createdBookingId) {
      const job = await prisma.photographyJob.findUnique({
        where: { bookingId: createdBookingId },
        select: { id: true },
      });
      if (job) {
        const assets = await prisma.photoAsset.findMany({
          where: { jobId: job.id },
          select: { id: true },
        });
        const assetIds = assets.map((a) => a.id);
        if (assetIds.length > 0) {
          await prisma.photoVersion.deleteMany({
            where: { photoAssetId: { in: assetIds } },
          });
          await prisma.revisionRequest.deleteMany({
            where: { photoAssetId: { in: assetIds } },
          });
          await prisma.photoSelection.deleteMany({
            where: { photoAssetId: { in: assetIds } },
          });
          await prisma.photoAsset.deleteMany({ where: { id: { in: assetIds } } });
        }
        await prisma.gallery.deleteMany({ where: { jobId: job.id } });
        await prisma.jobAssignment.deleteMany({ where: { jobId: job.id } });
        await prisma.photographyJob.deleteMany({ where: { id: job.id } });
      }
      await prisma.booking.deleteMany({ where: { id: createdBookingId } });
    }

    if (createdServiceId) {
      await prisma.service.deleteMany({ where: { id: createdServiceId } });
    }

    if (createdEmails.length > 0) {
      const users = await prisma.user.findMany({
        where: { email: { in: createdEmails } },
        select: { id: true },
      });
      const userIds = users.map((u) => u.id);
      if (userIds.length > 0) {
        await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.customerProfile.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.photographerProfile.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    }

    await prisma.$disconnect();
  });

  it('enforces one active photographer per job, photographer isolation, and gallery publication controls', async () => {
    // 1. Admin creates job and assigns Photographer 1
    const jobRes = await request
      .post(`/api/admin/bookings/${confirmedBookingId}/job`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        shootNotes: 'Outdoor lighting kit needed',
        photographerProfileId: photo1ProfileId,
      });
    expect(jobRes.status).toBe(201);
    const jobId = jobRes.body.data.job.id as string;

    // Assigning Photographer 2 without replaceExisting=true is blocked (one-active-photographer rule)
    const conflictAssign = await request
      .post(`/api/admin/jobs/${jobId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ photographerProfileId: photo2ProfileId, replaceExisting: false });
    expect(conflictAssign.status).toBe(409);

    // Reassigning with replaceExisting=true removes Photographer 1 and activates Photographer 2
    const replaceAssign = await request
      .post(`/api/admin/jobs/${jobId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ photographerProfileId: photo2ProfileId, replaceExisting: true });
    expect(replaceAssign.status).toBe(200);

    // Unassigned Photographer 1 cannot access job or upload photos (DB-15)
    const unassignedView = await request
      .get(`/api/photographer/jobs/${jobId}`)
      .set('Authorization', `Bearer ${photo1Token}`);
    expect(unassignedView.status).toBe(403);

    // Assigned Photographer 2 views job and updates progress
    const p2Jobs = await request
      .get('/api/photographer/jobs')
      .set('Authorization', `Bearer ${photo2Token}`);
    expect(p2Jobs.status).toBe(200);
    expect(p2Jobs.body.data.jobs.some((j: { id: string }) => j.id === jobId)).toBe(true);

    const progressRes = await request
      .patch(`/api/photographer/jobs/${jobId}/progress`)
      .set('Authorization', `Bearer ${photo2Token}`)
      .send({ status: 'IN_PROGRESS', shootNotes: 'Shoot started' });
    expect(progressRes.status).toBe(200);
    expect(progressRes.body.data.job.status).toBe('IN_PROGRESS');

    // 2. Photographer 2 uploads ORIGINAL, PREVIEW, and FINAL assets
    const origRes = await request
      .post(`/api/jobs/${jobId}/photos`)
      .set('Authorization', `Bearer ${photo2Token}`)
      .field('assetType', 'ORIGINAL')
      .attach('photo', VALID_PNG_BUFFER, 'raw_01.png');
    expect(origRes.status).toBe(201);
    const originalId = origRes.body.data.asset.id as string;
    uploadedPhotoPaths.push(origRes.body.data.asset.filePath);

    const prevRes = await request
      .post(`/api/jobs/${jobId}/photos`)
      .set('Authorization', `Bearer ${photo2Token}`)
      .field('assetType', 'PREVIEW')
      .field('caption', 'Edited preview 1')
      .attach('photo', VALID_PNG_BUFFER, 'preview_01.png');
    expect(prevRes.status).toBe(201);
    const previewId = prevRes.body.data.asset.id as string;
    uploadedPhotoPaths.push(prevRes.body.data.asset.filePath);

    const finalRes = await request
      .post(`/api/jobs/${jobId}/photos`)
      .set('Authorization', `Bearer ${photo2Token}`)
      .field('assetType', 'FINAL')
      .field('caption', 'Final master 1')
      .attach('photo', VALID_PNG_BUFFER, 'final_01.png');
    expect(finalRes.status).toBe(201);
    const finalId = finalRes.body.data.asset.id as string;
    uploadedPhotoPaths.push(finalRes.body.data.asset.filePath);

    // 3. Before Admin publishes, Customer A CANNOT download FINAL or ORIGINAL photos (BR-20 / AT-11)
    const prematureFinalDl = await request
      .get(`/api/photos/${finalId}/download`)
      .set('Authorization', `Bearer ${custAToken}`);
    expect(prematureFinalDl.status).toBe(403);

    const origDl = await request
      .get(`/api/photos/${originalId}/download`)
      .set('Authorization', `Bearer ${custAToken}`);
    expect(origDl.status).toBe(403);

    // 4. Admin publishes PREVIEW gallery -> Customer A sees ONLY PREVIEW, selects FAVORITE, submits revisions (max 2)
    const pubPreview = await request
      .patch(`/api/admin/jobs/${jobId}/gallery/publish`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ mode: 'PREVIEW' });
    expect(pubPreview.status).toBe(200);
    const galleryId = pubPreview.body.data.gallery.id as string;

    // Customer B cannot view Customer A's gallery (AT-09)
    const custBGallery = await request
      .get(`/api/galleries/${galleryId}`)
      .set('Authorization', `Bearer ${custBToken}`);
    expect(custBGallery.status).toBe(403);

    const custAGallery = await request
      .get(`/api/galleries/${galleryId}`)
      .set('Authorization', `Bearer ${custAToken}`);
    expect(custAGallery.status).toBe(200);
    expect(custAGallery.body.data.gallery.photoAssets.length).toBe(1);
    expect(custAGallery.body.data.gallery.photoAssets[0].id).toBe(previewId);

    const favRes = await request
      .post(`/api/photos/${previewId}/selections`)
      .set('Authorization', `Bearer ${custAToken}`)
      .send({ selectionType: 'FAVORITE' });
    expect(favRes.status).toBe(201);

    const rev1 = await request
      .post(`/api/photos/${previewId}/revisions`)
      .set('Authorization', `Bearer ${custAToken}`)
      .send({ description: 'Slightly warmer skin tones please.' });
    expect(rev1.status).toBe(201);

    const rev2 = await request
      .post(`/api/photos/${previewId}/revisions`)
      .set('Authorization', `Bearer ${custAToken}`)
      .send({ description: 'Crop slightly tighter on the left.' });
    expect(rev2.status).toBe(201);

    // 3rd revision exceeds configured default includedRevisionRounds = 2
    const rev3 = await request
      .post(`/api/photos/${previewId}/revisions`)
      .set('Authorization', `Bearer ${custAToken}`)
      .send({ description: 'One more adjustment.' });
    expect(rev3.status).toBe(400);
    expect(rev3.body.code).toBe('REVISION_LIMIT_EXCEEDED');

    // Assigned Photographer 2 completes revision 1
    const handleRev = await request
      .patch(`/api/revisions/${rev1.body.data.revision.id}`)
      .set('Authorization', `Bearer ${photo2Token}`)
      .send({ status: 'COMPLETED' });
    expect(handleRev.status).toBe(200);
    expect(handleRev.body.data.revision.status).toBe('COMPLETED');

    // 5. Admin publishes FINAL gallery -> Customer A approves & downloads FINAL photo
    const pubFinal = await request
      .patch(`/api/admin/jobs/${jobId}/gallery/publish`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ mode: 'FINAL' });
    expect(pubFinal.status).toBe(200);
    expect(pubFinal.body.data.gallery.status).toBe('PUBLISHED');

    const finalApproval = await request
      .post(`/api/photos/${finalId}/selections`)
      .set('Authorization', `Bearer ${custAToken}`)
      .send({ selectionType: 'FINAL_APPROVAL' });
    expect(finalApproval.status).toBe(201);

    const finalDl = await request
      .get(`/api/photos/${finalId}/download`)
      .set('Authorization', `Bearer ${custAToken}`);
    expect(finalDl.status).toBe(200);
    expect(finalDl.headers['content-type']).toContain('image/png');

    // Customer B still cannot download Customer A's final photo
    const custBPhotoDl = await request
      .get(`/api/photos/${finalId}/download`)
      .set('Authorization', `Bearer ${custBToken}`);
    expect(custBPhotoDl.status).toBe(403);

    // 6. Batch multi-upload, edited version preservation, Admin review (approve/reject), delivery & ZIP download
    const batchRes = await request
      .post(`/api/jobs/${jobId}/photos/batch`)
      .set('Authorization', `Bearer ${photo2Token}`)
      .field('assetType', 'ORIGINAL')
      .field('category', 'Portraits')
      .attach('photos', VALID_PNG_BUFFER, 'batch_orig_1.png')
      .attach('photos', Buffer.from('MZ_FAKE_EXE'), 'malware.exe');
    expect(batchRes.status).toBe(201);
    expect(batchRes.body.data.uploadedCount).toBe(1);
    expect(batchRes.body.data.failedCount).toBe(1);
    const batchOrigId = batchRes.body.data.succeeded[0].id as string;
    uploadedPhotoPaths.push(batchRes.body.data.succeeded[0].filePath);

    // Uploading edited version against ORIGINAL creates linked child without overwriting ORIGINAL
    const editFromOrigRes = await request
      .post(`/api/photos/${batchOrigId}/versions`)
      .set('Authorization', `Bearer ${photo2Token}`)
      .field('assetType', 'PREVIEW')
      .field('editingNotes', 'Color balanced first edit')
      .attach('photo', VALID_PNG_BUFFER, 'batch_edit_v1.png');
    expect(editFromOrigRes.status).toBe(201);
    const childEditId = editFromOrigRes.body.data.asset.id as string;
    expect(childEditId).not.toBe(batchOrigId);
    uploadedPhotoPaths.push(editFromOrigRes.body.data.asset.filePath);

    // Admin rejects edited preview -> requires mandatory notes & stays hidden from customer
    const rejectEditRes = await request
      .patch(`/api/admin/photos/${childEditId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'REJECT', reviewNotes: 'Adjust highlights slightly' });
    expect(rejectEditRes.status).toBe(200);
    expect(rejectEditRes.body.data.asset.reviewStatus).toBe('REJECTED');

    // Photographer uploads v2 on edited asset without deleting v1
    const editV2Res = await request
      .post(`/api/photos/${childEditId}/versions`)
      .set('Authorization', `Bearer ${photo2Token}`)
      .field('assetType', 'FINAL')
      .field('editingNotes', 'Highlights fixed in v2')
      .attach('photo', VALID_PNG_BUFFER, 'batch_final_v2.png');
    expect(editV2Res.status).toBe(201);
    expect(editV2Res.body.data.asset.currentVersionNumber).toBe(2);
    uploadedPhotoPaths.push(editV2Res.body.data.asset.filePath);

    const versionsList = await request
      .get(`/api/photos/${childEditId}/versions`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(versionsList.status).toBe(200);
    expect(versionsList.body.data.versions.length).toBe(2);

    const approveV2Res = await request
      .patch(`/api/admin/photos/${childEditId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE', promoteToFinal: true });
    expect(approveV2Res.status).toBe(200);

    const deliverRes = await request
      .patch(`/api/admin/jobs/${jobId}/gallery/deliver`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ deliveryNotes: 'All finals delivered.' });
    expect(deliverRes.status).toBe(200);
    expect(deliverRes.body.data.gallery.deliveredAt).toBeTruthy();

    // Customer A downloads ZIP bundle of final deliverables; Customer B gets 403
    const [zipCustA, zipCustB] = await Promise.all([
      request
        .get(`/api/galleries/${galleryId}/download-zip`)
        .set('Authorization', `Bearer ${custAToken}`),
      request
        .get(`/api/galleries/${galleryId}/download-zip`)
        .set('Authorization', `Bearer ${custBToken}`),
    ]);
    expect(zipCustA.status).toBe(200);
    expect(zipCustA.headers['content-type']).toContain('application/zip');
    expect(zipCustB.status).toBe(403);
  });
});
