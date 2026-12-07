import fs from 'node:fs/promises';
import path from 'node:path';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Duplex } from 'node:stream';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AssetType,
  AssignmentStatus,
  BookingStatus,
  BookingType,
  GalleryStatus,
  JobStatus,
  PhotoReviewStatus,
  PhotoStage,
  RevisionStatus,
  SelectionType,
  UserRole,
} from '@prisma/client';

const {
  mockPrisma,
  mockRecordAuditLog,
  mockSafeDispatchNotifications,
  mockNotifyActiveAdmins,
  mockNotifyActiveJobPhotographer,
} = vi.hoisted(() => {
  const prismaObj = {
    user: { findUnique: vi.fn(), findMany: vi.fn() },
    revokedToken: { findUnique: vi.fn() },
    customerProfile: { findUnique: vi.fn() },
    photographerProfile: { findUnique: vi.fn() },
    studioSetting: { findFirst: vi.fn() },
    photographyJob: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    jobAssignment: {
      findFirst: vi.fn(),
      upsert: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    gallery: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    photoAsset: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    photoVersion: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    photoSelection: {
      upsert: vi.fn(),
      deleteMany: vi.fn(),
      findMany: vi.fn(),
    },
    revisionRequest: {
      findUnique: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    booking: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    $transaction: vi.fn(),
  };
  return {
    mockPrisma: prismaObj,
    mockRecordAuditLog: vi.fn(),
    mockSafeDispatchNotifications: vi.fn(),
    mockNotifyActiveAdmins: vi.fn(),
    mockNotifyActiveJobPhotographer: vi.fn(),
  };
});

vi.mock('../config/prisma', () => ({ prisma: mockPrisma }));
vi.mock('../services/audit.service', () => ({ recordAuditLog: mockRecordAuditLog }));
vi.mock('../services/notification.service', () => ({
  dispatchNotifications: mockSafeDispatchNotifications,
}));
vi.mock('../services/domainHelpers', async () => {
  const actual = await vi.importActual<typeof import('../services/domainHelpers')>(
    '../services/domainHelpers'
  );
  return {
    ...actual,
    safeDispatchNotifications: mockSafeDispatchNotifications,
    notifyActiveAdmins: mockNotifyActiveAdmins,
    notifyActiveJobPhotographer: mockNotifyActiveJobPhotographer,
  };
});

import app from '../app';
import { signAccessToken } from '../utils/jwt';
import { removePrivateFile, saveValidatedPhotoFile } from '../utils/upload';
import { buildZipArchive } from '../utils/zip';
import * as jgService from '../services/jobGallery.service';

// Valid minimal 1x1 PNG (67 bytes with real IHDR width=1 height=1)
const REAL_1X1_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

// Corrupted PNG (0x0 IHDR dimensions, 24+ bytes)
const ZERO_DIM_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d494844520000000000000000080600000000000000',
  'hex'
);

function makeMulterFile(name: string, buffer: Buffer, mimetype = 'image/png'): Express.Multer.File {
  return {
    fieldname: 'photos',
    originalname: name,
    encoding: '7bit',
    mimetype,
    size: buffer.length,
    buffer,
    destination: '',
    filename: '',
    path: '',
    stream: undefined as never,
  };
}

async function dispatchApp(input: {
  method: string;
  url: string;
  token?: string;
  body?: unknown;
}): Promise<{ status: number; headers: Record<string, unknown>; raw: Buffer; body: any }> {
  const payload = input.body !== undefined ? Buffer.from(JSON.stringify(input.body)) : null;
  let cursor = 0;

  const socket = new Duplex({
    read() {
      if (payload && cursor < payload.length) {
        const chunk = payload.subarray(cursor);
        cursor = payload.length;
        this.push(chunk);
      } else {
        this.push(null);
      }
    },
    write(_chunk, _enc, cb) {
      cb();
    },
  }) as Duplex & { remoteAddress?: string };
  socket.remoteAddress = '127.0.0.1';

  const req = new IncomingMessage(socket as never);
  req.method = input.method;
  req.url = input.url;
  req.headers = {
    host: 'localhost',
    ...(input.token ? { authorization: `Bearer ${input.token}` } : {}),
    ...(payload
      ? {
          'content-type': 'application/json',
          'content-length': String(payload.length),
        }
      : {}),
  };
  if (payload) req.push(payload);
  req.push(null);

  const res = new ServerResponse(req);
  const chunks: Buffer[] = [];

  return new Promise((resolve, reject) => {
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = ((chunk: unknown, encoding?: BufferEncoding, cb?: () => void) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), encoding));
      }
      return origWrite(chunk as never, encoding as never, cb as never);
    }) as typeof res.write;

    res.end = ((chunk?: unknown, encoding?: BufferEncoding, cb?: () => void) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), encoding));
      }
      const raw = Buffer.concat(chunks);
      const rawText = raw.toString('utf8');
      let parsed: unknown = rawText;
      try {
        parsed = rawText ? JSON.parse(rawText) : null;
      } catch {
        parsed = rawText;
      }
      const result = origEnd(chunk as never, encoding as never, cb as never);
      resolve({
        status: res.statusCode,
        headers: res.getHeaders(),
        raw,
        body: parsed,
      });
      return result;
    }) as typeof res.end;

    res.on('error', reject);
    app(req as never, res as never);
  });
}

describe('Photography Upload, Editing Versions, Review, Revisions & ZIP Delivery Workflow', () => {
  const createdTempFiles: string[] = [];

  const adminUserId = 1n;
  const photo1UserId = 10n;
  const photo2UserId = 11n;
  const custAUserId = 20n;
  const custBUserId = 21n;

  const photo1ProfileId = 110n;
  const photo2ProfileId = 111n;
  const custAProfileId = 220n;
  const custBProfileId = 221n;

  const bookingId = 301n;
  const jobId = 401n;
  const galleryId = 501n;
  const origAssetId = 601n;
  const previewAssetId = 602n;
  const finalAssetId = 603n;
  const revId = 701n;

  const adminToken = signAccessToken({ userId: adminUserId, role: UserRole.ADMIN, tokenVersion: 1 }).token;
  const photo1Token = signAccessToken({ userId: photo1UserId, role: UserRole.PHOTOGRAPHER, tokenVersion: 1 }).token;
  const photo2Token = signAccessToken({ userId: photo2UserId, role: UserRole.PHOTOGRAPHER, tokenVersion: 1 }).token;
  const custAToken = signAccessToken({ userId: custAUserId, role: UserRole.CUSTOMER, tokenVersion: 1 }).token;
  const custBToken = signAccessToken({ userId: custBUserId, role: UserRole.CUSTOMER, tokenVersion: 1 }).token;

  afterAll(async () => {
    for (const rel of createdTempFiles) {
      await removePrivateFile(rel);
    }
    try {
      const testJobDir = path.resolve(process.cwd(), process.env.UPLOAD_DIR || 'uploads', 'jobs', '999401');
      await fs.rm(testJobDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockPrisma) => unknown) =>
      cb(mockPrisma)
    );
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
    mockPrisma.studioSetting.findFirst.mockResolvedValue({
      includedRevisionRounds: 2,
      maxPhotoSizeMb: 50,
    });
    mockRecordAuditLog.mockResolvedValue(undefined);
    mockSafeDispatchNotifications.mockResolvedValue(undefined);
    mockNotifyActiveAdmins.mockResolvedValue(undefined);
    mockNotifyActiveJobPhotographer.mockResolvedValue(undefined);

    mockPrisma.user.findUnique.mockImplementation(async ({ where }: { where: { id: bigint } }) => {
      const map: Record<string, { id: bigint; role: UserRole; email: string; fullName: string }> = {
        [adminUserId.toString()]: { id: adminUserId, role: UserRole.ADMIN, email: 'a@t.local', fullName: 'Admin' },
        [photo1UserId.toString()]: { id: photo1UserId, role: UserRole.PHOTOGRAPHER, email: 'p1@t.local', fullName: 'Photo 1' },
        [photo2UserId.toString()]: { id: photo2UserId, role: UserRole.PHOTOGRAPHER, email: 'p2@t.local', fullName: 'Photo 2' },
        [custAUserId.toString()]: { id: custAUserId, role: UserRole.CUSTOMER, email: 'ca@t.local', fullName: 'Cust A' },
        [custBUserId.toString()]: { id: custBUserId, role: UserRole.CUSTOMER, email: 'cb@t.local', fullName: 'Cust B' },
      };
      const found = map[where.id.toString()];
      return found
        ? { ...found, isActive: true, mustChangePassword: false, tokenVersion: 1 }
        : null;
    });

    mockPrisma.photographerProfile.findUnique.mockImplementation(
      async ({ where }: { where: { userId: bigint } }) => {
        if (where.userId === photo1UserId) return { id: photo1ProfileId };
        if (where.userId === photo2UserId) return { id: photo2ProfileId };
        return null;
      }
    );

    mockPrisma.customerProfile.findUnique.mockImplementation(
      async ({ where }: { where: { userId: bigint } }) => {
        if (where.userId === custAUserId) return { id: custAProfileId };
        if (where.userId === custBUserId) return { id: custBProfileId };
        return null;
      }
    );

    mockPrisma.jobAssignment.findFirst.mockImplementation(
      async ({ where }: { where: { jobId: bigint; photographerId: bigint } }) => {
        if (where.jobId === jobId && where.photographerId === photo1ProfileId) {
          return { id: 1n };
        }
        return null;
      }
    );
  });

  it('validates file signature, extension, dimensions, and configurable size limit on photo upload', async () => {
    const valid = await saveValidatedPhotoFile({
      file: makeMulterFile('shoot_01.png', REAL_1X1_PNG, 'image/png'),
      jobId: 999401n,
      maxSizeMb: 50,
    });
    createdTempFiles.push(valid.relativePath);
    expect(valid.width).toBe(1);
    expect(valid.height).toBe(1);
    expect(valid.mimeType).toBe('image/png');
    expect(valid.relativePath).toMatch(/^jobs[\\/]999401[\\/].*\.png$/);

    await expect(
      saveValidatedPhotoFile({
        file: makeMulterFile('payload.exe', Buffer.from('MZ\x90\x00'), 'application/octet-stream'),
        jobId: 999401n,
      })
    ).rejects.toMatchObject({ code: 'INVALID_FILE_TYPE' });

    await expect(
      saveValidatedPhotoFile({
        file: makeMulterFile('spoofed.jpg', Buffer.from('<html>not-an-image</html>'), 'image/jpeg'),
        jobId: 999401n,
      })
    ).rejects.toMatchObject({ code: 'INVALID_FILE_TYPE' });

    await expect(
      saveValidatedPhotoFile({
        file: makeMulterFile('broken.png', ZERO_DIM_PNG, 'image/png'),
        jobId: 999401n,
      })
    ).rejects.toMatchObject({ code: 'INVALID_IMAGE_DIMENSIONS' });

    const oversized = Buffer.concat([REAL_1X1_PNG, Buffer.alloc(2 * 1024 * 1024)]);
    await expect(
      saveValidatedPhotoFile({
        file: makeMulterFile('huge.png', oversized, 'image/png'),
        jobId: 999401n,
        maxSizeMb: 1,
      })
    ).rejects.toMatchObject({ code: 'INVALID_FILE_SIZE' });
  });

  it('enforces assigned-photographer isolation, supports multi-photo batch upload & linked edited versions', async () => {
    // Unassigned Photographer 2 blocked from reading photos or uploading
    const photo2Read = await dispatchApp({
      method: 'GET',
      url: `/api/jobs/${jobId}/photos`,
      token: photo2Token,
    });
    expect(photo2Read.status).toBe(403);
    expect(photo2Read.body.code).toBe('JOB_ACCESS_DENIED');

    await expect(
      jgService.uploadJobPhotosBatch({
        userId: photo2UserId,
        role: UserRole.PHOTOGRAPHER,
        jobId,
        data: { assetType: AssetType.ORIGINAL },
        files: [makeMulterFile('unauth.png', REAL_1X1_PNG)],
      })
    ).rejects.toMatchObject({ code: 'JOB_ACCESS_DENIED' });

    // Assigned Photographer 1 batch uploads mixed valid + spoofed file
    mockPrisma.photographyJob.findUnique.mockResolvedValue({
      id: jobId,
      bookingId,
      jobNumber: 'JOB-20261207-001',
      status: JobStatus.IN_PROGRESS,
      gallery: { id: galleryId, status: GalleryStatus.DRAFT },
      booking: {
        customerId: custAProfileId,
        bookingNumber: 'BK-100',
        service: { name: 'Studio Portrait' },
        customer: { userId: custAUserId },
      },
    });
    mockPrisma.gallery.findUnique.mockResolvedValue({ id: galleryId, status: GalleryStatus.DRAFT });
    mockPrisma.photoAsset.create.mockImplementation(async ({ data }: { data: Record<string, any> }) => ({
      id: origAssetId,
      ...data,
      uploadedAt: new Date(),
    }));
    mockPrisma.photoAsset.updateMany.mockResolvedValue({ count: 1 });

    const batchRes = await jgService.uploadJobPhotosBatch({
      userId: photo1UserId,
      role: UserRole.PHOTOGRAPHER,
      jobId,
      data: { assetType: AssetType.ORIGINAL, category: 'Portraits', caption: 'Raw shot' },
      files: [
        makeMulterFile('shot1.png', REAL_1X1_PNG, 'image/png'),
        makeMulterFile('virus.exe', Buffer.from('MZ-BAD'), 'application/octet-stream'),
      ],
    });
    for (const s of batchRes.succeeded as Array<{ filePath: string }>) {
      createdTempFiles.push(s.filePath);
    }

    expect(batchRes.uploadedCount).toBe(1);
    expect(batchRes.failedCount).toBe(1);
    expect((batchRes.succeeded as Array<{ stage: string; width: number }>)[0].stage).toBe('ORIGINAL_UPLOADED');
    expect((batchRes.succeeded as Array<{ width: number }>)[0].width).toBe(1);
    expect(mockNotifyActiveAdmins).toHaveBeenCalledTimes(1);

    // Upload edited version against ORIGINAL creates linked child asset (does NOT overwrite ORIGINAL)
    mockPrisma.photoAsset.findUnique.mockResolvedValue({
      id: origAssetId,
      jobId,
      assetType: AssetType.ORIGINAL,
      caption: 'Raw shot',
      category: 'Portraits',
      job: {
        id: jobId,
        bookingId,
        jobNumber: 'JOB-20261207-001',
        status: JobStatus.EDITING,
        gallery: { id: galleryId, status: GalleryStatus.DRAFT },
        booking: {
          customerId: custAProfileId,
          bookingNumber: 'BK-100',
          service: { name: 'Studio Portrait' },
          customer: { userId: custAUserId },
        },
      },
    });
    mockPrisma.photoAsset.findFirst.mockResolvedValue(null);
    mockPrisma.photoAsset.create.mockImplementation(async ({ data }: { data: Record<string, any> }) => ({
      id: previewAssetId,
      ...data,
      uploadedAt: new Date(),
    }));

    const editedChild = await jgService.uploadEditedPhotoVersion({
      userId: photo1UserId,
      role: UserRole.PHOTOGRAPHER,
      photoId: origAssetId,
      data: {
        assetType: AssetType.PREVIEW,
        stage: PhotoStage.ADMIN_REVIEW,
        editingNotes: 'Retouched skin & color balanced',
      },
      file: makeMulterFile('shot1_edited.png', REAL_1X1_PNG, 'image/png'),
    });
    createdTempFiles.push((editedChild as { filePath: string }).filePath);

    expect((editedChild as { id: string }).id).toBe(previewAssetId.toString());
    expect((editedChild as { parentAssetId: string }).parentAssetId).toBe(origAssetId.toString());
    expect((editedChild as { stage: string }).stage).toBe('ADMIN_REVIEW');
  });

  it('enforces Admin image approval & rejection, Customer revision rounds, and ZIP final downloads with strict privacy', async () => {
    // 1. Admin reject requires mandatory reviewNotes -> Zod rejects empty reason (400)
    const missingReason = await dispatchApp({
      method: 'PATCH',
      url: `/api/admin/photos/${previewAssetId}/review`,
      token: adminToken,
      body: { decision: 'REJECT' },
    });
    expect(missingReason.status).toBe(400);

    // Photographer cannot call admin review endpoint (403)
    const photoReview = await dispatchApp({
      method: 'PATCH',
      url: `/api/admin/photos/${previewAssetId}/review`,
      token: photo1Token,
      body: { decision: 'APPROVE' },
    });
    expect(photoReview.status).toBe(403);

    // Admin rejects preview with reason -> notifies photographer
    mockPrisma.photoAsset.findUnique.mockResolvedValue({
      id: previewAssetId,
      jobId,
      assetType: AssetType.PREVIEW,
      stage: PhotoStage.ADMIN_REVIEW,
      reviewStatus: PhotoReviewStatus.PENDING,
      originalFilename: 'shot1_edited.png',
      job: { id: jobId, jobNumber: 'JOB-20261207-001', gallery: { id: galleryId, status: GalleryStatus.DRAFT } },
    });
    mockPrisma.photoAsset.update.mockResolvedValue({
      id: previewAssetId,
      assetType: AssetType.PREVIEW,
      stage: PhotoStage.REVISION_REQUESTED,
      reviewStatus: PhotoReviewStatus.REJECTED,
      reviewNotes: 'White balance too warm',
    });
    mockPrisma.photoVersion.updateMany.mockResolvedValue({ count: 1 });

    const rejectRes = await dispatchApp({
      method: 'PATCH',
      url: `/api/admin/photos/${previewAssetId}/review`,
      token: adminToken,
      body: { decision: 'REJECT', reviewNotes: 'White balance too warm' },
    });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.asset.reviewStatus).toBe('REJECTED');
    expect(mockNotifyActiveJobPhotographer).toHaveBeenCalledTimes(1);

    // 2. Customer gallery ownership & revision round limit enforcement
    mockPrisma.gallery.findUnique.mockResolvedValue({
      id: galleryId,
      jobId,
      customerId: custAProfileId,
      title: 'Wedding Gallery',
      status: GalleryStatus.PUBLISHED,
      photoAssets: [],
    });

    const crossCustGallery = await dispatchApp({
      method: 'GET',
      url: `/api/galleries/${galleryId}`,
      token: custBToken,
    });
    expect(crossCustGallery.status).toBe(403);

    mockPrisma.photoAsset.findUnique.mockResolvedValue({
      id: previewAssetId,
      jobId,
      galleryId,
      isPublished: true,
      assetType: AssetType.PREVIEW,
      reviewStatus: PhotoReviewStatus.APPROVED,
      originalFilename: 'shot1_edited.png',
      job: { id: jobId, jobNumber: 'JOB-20261207-001', bookingId, booking: { customerId: custAProfileId, bookingNumber: 'BK-100' } },
    });
    mockPrisma.revisionRequest.count.mockResolvedValue(2); // Already at limit 2

    const overLimitRev = await dispatchApp({
      method: 'POST',
      url: `/api/photos/${previewAssetId}/revisions`,
      token: custAToken,
      body: { description: 'Third revision exceeding limit.' },
    });
    expect(overLimitRev.status).toBe(400);
    expect(overLimitRev.body.code).toBe('REVISION_LIMIT_EXCEEDED');

    // Within limit succeeds
    mockPrisma.revisionRequest.count.mockResolvedValue(1);
    mockPrisma.revisionRequest.create.mockResolvedValue({
      id: revId,
      photoAssetId: previewAssetId,
      roundNumber: 2,
      status: RevisionStatus.OPEN,
    });
    const okRev = await dispatchApp({
      method: 'POST',
      url: `/api/photos/${previewAssetId}/revisions`,
      token: custAToken,
      body: { description: 'Soften background blur slightly.' },
    });
    expect(okRev.status).toBe(201);

    // 3. Customer private file access blocks ORIGINAL & non-final downloads
    mockPrisma.photoAsset.findUnique.mockResolvedValue({
      id: origAssetId,
      jobId,
      isPublished: false,
      assetType: AssetType.ORIGINAL,
      gallery: { status: GalleryStatus.PUBLISHED },
      job: { booking: { customerId: custAProfileId } },
    });
    const origDl = await dispatchApp({
      method: 'GET',
      url: `/api/photos/${origAssetId}/download`,
      token: custAToken,
    });
    expect(origDl.status).toBe(403);
    expect(origDl.body.code).toBe('PHOTO_NOT_PUBLISHED');

    // Customer preview of FINAL when DELIVERED works, and ZIP download bundles real PKZIP bytes!
    const savedFinal = await saveValidatedPhotoFile({
      file: makeMulterFile('final_master_01.png', REAL_1X1_PNG, 'image/png'),
      jobId: 999401n,
    });
    createdTempFiles.push(savedFinal.relativePath);

    mockPrisma.gallery.findUnique.mockResolvedValue({
      id: galleryId,
      customerId: custAProfileId,
      status: GalleryStatus.PUBLISHED,
      job: { id: jobId, jobNumber: 'JOB-20261207-001' },
      photoAssets: [
        {
          id: finalAssetId,
          originalFilename: 'final_master_01.png',
          filePath: savedFinal.relativePath,
          mimeType: 'image/png',
          assetType: AssetType.FINAL,
          stage: PhotoStage.DELIVERED,
          uploadedAt: new Date(),
        },
      ],
    });

    const zipRes = await dispatchApp({
      method: 'GET',
      url: `/api/galleries/${galleryId}/download-zip`,
      token: custAToken,
    });
    expect(zipRes.status).toBe(200);
    expect(zipRes.headers['content-type']).toBe('application/zip');
    // Standard PKZIP local file signature PK\x03\x04
    expect(zipRes.raw.subarray(0, 4).toString('hex')).toBe('504b0304');
    expect(zipRes.raw.includes(Buffer.from('final_master_01.png'))).toBe(true);

    // Cross-customer ZIP attempt returns 403
    const crossZip = await dispatchApp({
      method: 'GET',
      url: `/api/galleries/${galleryId}/download-zip`,
      token: custBToken,
    });
    expect(crossZip.status).toBe(403);

    // Photographer cannot download customer final ZIP archive (403)
    const photoZip = await dispatchApp({
      method: 'GET',
      url: `/api/galleries/${galleryId}/download-zip`,
      token: photo1Token,
    });
    expect(photoZip.status).toBe(403);

    // Direct ZIP builder handles duplicate filenames safely without colliding
    const dupZip = buildZipArchive([
      { filename: 'portrait.png', data: REAL_1X1_PNG },
      { filename: 'portrait.png', data: REAL_1X1_PNG },
    ]);
    expect(dupZip.includes(Buffer.from('portrait.png'))).toBe(true);
    expect(dupZip.includes(Buffer.from('portrait_2.png'))).toBe(true);
  });
});
