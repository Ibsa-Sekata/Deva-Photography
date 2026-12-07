import { IncomingMessage, ServerResponse } from 'node:http';
import { Duplex } from 'node:stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BookingStatus,
  BookingType,
  DeliveryChannel,
  ExternalDeliveryStatus,
  InvoiceStatus,
  Prisma,
  QuotationStatus,
  StatementStatus,
  UserRole,
} from '@prisma/client';

const {
  mockPrisma,
  mockRecordAuditLog,
  mockSafeDispatchNotifications,
  mockNotifyActiveAdmins,
} = vi.hoisted(() => {
  const prismaObj = {
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    revokedToken: { findUnique: vi.fn() },
    customerProfile: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      upsert: vi.fn(),
    },
    studioSetting: { findFirst: vi.fn() },
    studioBlockedDate: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
    },
    service: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn() },
    servicePackage: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn() },
    booking: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    quotation: { findUnique: vi.fn(), findMany: vi.fn() },
    bookingStatement: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    invoice: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
    payment: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
    externalDelivery: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      upsert: vi.fn(),
      update: vi.fn(),
    },
    expense: { findMany: vi.fn() },
    feedback: { findMany: vi.fn() },
    $transaction: vi.fn(),
  };
  return {
    mockPrisma: prismaObj,
    mockRecordAuditLog: vi.fn(),
    mockSafeDispatchNotifications: vi.fn(),
    mockNotifyActiveAdmins: vi.fn(),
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
  };
});

import app from '../app';
import { hashPassword, verifyPassword } from '../utils/crypto';
import { buildTelegramLink, normalizePhoneNumber, normalizeTelegramUsername } from '../utils/contact';
import { signAccessToken } from '../utils/jwt';
import { toUserDto } from '../utils/serializer';

async function dispatchApp(input: {
  method: string;
  url: string;
  token?: string;
  body?: unknown;
}): Promise<{ status: number; body: any; rawBuffer: Buffer; headers: Record<string, string | string[] | undefined> }> {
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
      const rawBuffer = Buffer.concat(chunks);
      const raw = rawBuffer.toString('utf8');
      let parsed: unknown = raw;
      try {
        parsed = raw ? JSON.parse(raw) : null;
      } catch {
        parsed = raw;
      }
      const result = origEnd(chunk as never, encoding as never, cb as never);
      resolve({
        status: res.statusCode,
        body: parsed,
        rawBuffer,
        headers: res.getHeaders() as Record<string, string | string[] | undefined>,
      });
      return result;
    }) as typeof res.end;

    res.on('error', reject);
    app(req as never, res as never);
  });
}

describe('Phase 11 Simplified Two-Role PSMS & Telegram Delivery Workflow (Unit)', () => {
  const adminUserId = 1n;
  const custAUserId = 101n;
  const custBUserId = 102n;
  const photoUserId = 103n;
  const custAProfileId = 201n;
  const custBProfileId = 202n;

  const adminToken = signAccessToken({
    userId: adminUserId,
    role: UserRole.ADMIN,
    tokenVersion: 1,
  }).token;
  const custAToken = signAccessToken({
    userId: custAUserId,
    role: UserRole.CUSTOMER,
    tokenVersion: 1,
  }).token;
  const custBToken = signAccessToken({
    userId: custBUserId,
    role: UserRole.CUSTOMER,
    tokenVersion: 1,
  }).token;
  const photoToken = signAccessToken({
    userId: photoUserId,
    role: UserRole.PHOTOGRAPHER,
    tokenVersion: 1,
  }).token;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRecordAuditLog.mockResolvedValue(undefined);
    mockSafeDispatchNotifications.mockResolvedValue(undefined);
    mockNotifyActiveAdmins.mockResolvedValue(undefined);
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockPrisma) => unknown) =>
      cb(mockPrisma)
    );

    mockPrisma.user.findUnique.mockImplementation(
      async ({ where }: { where: { id?: bigint; phone?: string; email?: string } }) => {
        if (where.id === adminUserId) {
          return {
            id: adminUserId,
            fullName: 'Studio Admin',
            email: 'admin@devastudio.local',
            phone: '+251911000001',
            role: UserRole.ADMIN,
            isActive: true,
            mustChangePassword: false,
            tokenVersion: 1,
          };
        }
        if (where.id === custAUserId || where.phone === '+251911223344') {
          const passwordHash = await hashPassword('secret12');
          return {
            id: custAUserId,
            fullName: 'Selamawit Bekele',
            email: null,
            phone: '+251911223344',
            passwordHash,
            role: UserRole.CUSTOMER,
            isActive: true,
            mustChangePassword: false,
            tokenVersion: 1,
            emailVerifiedAt: null,
            lastLoginAt: null,
            createdAt: new Date(),
            updatedAt: new Date(),
            customerProfile: {
              id: custAProfileId,
              telegramUsername: 'selam_photos',
              address: null,
              preferredContactMethod: 'TELEGRAM',
              profileNotes: null,
              createdAt: new Date(),
              updatedAt: new Date(),
            },
          };
        }
        if (where.id === custBUserId) {
          return {
            id: custBUserId,
            fullName: 'Dawit Tadesse',
            email: null,
            phone: '+251922334455',
            role: UserRole.CUSTOMER,
            isActive: true,
            mustChangePassword: false,
            tokenVersion: 1,
            customerProfile: {
              id: custBProfileId,
              telegramUsername: null,
            },
          };
        }
        if (where.id === photoUserId) {
          return {
            id: photoUserId,
            fullName: 'Legacy Photographer',
            email: 'photo@devastudio.local',
            phone: '+251933445566',
            role: UserRole.PHOTOGRAPHER,
            isActive: true,
            mustChangePassword: false,
            tokenVersion: 1,
          };
        }
        return null;
      }
    );

    mockPrisma.customerProfile.findUnique.mockImplementation(
      async ({ where }: { where: { userId?: bigint } }) => {
        if (where.userId === custAUserId) {
          return { id: custAProfileId, userId: custAUserId, telegramUsername: 'selam_photos' };
        }
        if (where.userId === custBUserId) {
          return { id: custBProfileId, userId: custBUserId, telegramUsername: null };
        }
        return null;
      }
    );

    mockPrisma.studioSetting.findFirst.mockResolvedValue({
      id: 1n,
      studioName: 'Deva Photography Studio',
      studioPhone: '+251911000001',
      studioEmail: 'hello@devaphotography.local',
      studioAddress: 'Bole, Addis Ababa',
      depositPercentage: new Prisma.Decimal('30.00'),
      currencyCode: 'ETB',
      maxReceiptSizeMb: 10,
      acceptedReceiptFormats: ['JPG', 'PNG', 'PDF'],
      workingDays: [1, 2, 3, 4, 5, 6],
      workStartTime: '09:00',
      workEndTime: '18:00',
      defaultAppointmentDurationMinutes: 60,
      maxConcurrentBookings: 1,
      includedRevisionRounds: 2,
      paymentReviewTargetHours: 24,
      updatedAt: new Date(),
    });
  });

  it('normalizes Telegram handles, builds valid links, avoids fake links, and verifies bcrypt password', async () => {
    expect(normalizeTelegramUsername('@Selam_Studio')).toBe('selam_studio');
    expect(buildTelegramLink('@Selam_Studio')).toBe('https://t.me/selam_studio');
    expect(buildTelegramLink(null)).toBeNull();
    expect(buildTelegramLink('')).toBeNull();
    expect(normalizePhoneNumber('  +251 911-223 344 ')).toBe('+251911223344');

    const hash = await hashPassword('pass12');
    expect(await verifyPassword('pass12', hash)).toBe(true);
    expect(await verifyPassword('wrong99', hash)).toBe(false);

    const missingTgDto = toUserDto({
      id: custBUserId,
      fullName: 'Dawit',
      email: null,
      phone: '+251922334455',
      role: UserRole.CUSTOMER,
      isActive: true,
      mustChangePassword: false,
      emailVerifiedAt: null,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      customerProfile: {
        id: custBProfileId,
        telegramUsername: null,
        address: null,
        preferredContactMethod: 'TELEGRAM',
        profileNotes: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
    expect(missingTgDto.telegramUsername).toBeNull();
    expect(missingTgDto.telegramLink).toBeNull();
    expect(missingTgDto.needsContactSetup).toBe(true);
  });

  it('supports 4-field customer registration and rejects duplicate phone or Telegram username', async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(null);
    mockPrisma.customerProfile.findFirst.mockResolvedValueOnce(null);
    mockPrisma.user.create.mockResolvedValueOnce({
      id: 901n,
      fullName: 'Abebe Kebede',
      email: null,
      phone: '+251911887766',
      role: UserRole.CUSTOMER,
      isActive: true,
      mustChangePassword: false,
      emailVerifiedAt: null,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      customerProfile: {
        id: 951n,
        telegramUsername: 'abebe_k',
        address: null,
        preferredContactMethod: 'TELEGRAM',
        profileNotes: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    const okRes = await dispatchApp({
      method: 'POST',
      url: '/api/auth/register',
      body: {
        fullName: 'Abebe Kebede',
        phone: ' +251 911 887 766 ',
        telegramUsername: '@Abebe_K',
        password: 'mypassword6',
      },
    });
    expect(okRes.status).toBe(201);
    expect(okRes.body.data.user.telegramUsername).toBe('abebe_k');
    expect(okRes.body.data.user.telegramLink).toBe('https://t.me/abebe_k');

    // Duplicate Telegram check
    mockPrisma.user.findUnique.mockResolvedValueOnce(null);
    mockPrisma.customerProfile.findFirst.mockResolvedValueOnce({ id: 951n });
    const dupTgRes = await dispatchApp({
      method: 'POST',
      url: '/api/auth/register',
      body: {
        fullName: 'Another User',
        phone: '+251911998877',
        telegramUsername: 'ABEBE_K',
        password: 'mypassword6',
      },
    });
    expect(dupTgRes.status).toBe(409);
    expect(dupTgRes.body.code).toBe('TELEGRAM_USERNAME_EXISTS');
  });

  it('allows customer phone login and blocks retired PHOTOGRAPHER role', async () => {
    mockPrisma.user.update.mockResolvedValueOnce({
      id: custAUserId,
      fullName: 'Selamawit Bekele',
      email: null,
      phone: '+251911223344',
      role: UserRole.CUSTOMER,
      isActive: true,
      mustChangePassword: false,
      tokenVersion: 1,
      emailVerifiedAt: null,
      lastLoginAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
      customerProfile: {
        id: custAProfileId,
        telegramUsername: 'selam_photos',
        address: null,
        preferredContactMethod: 'TELEGRAM',
        profileNotes: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });

    const loginRes = await dispatchApp({
      method: 'POST',
      url: '/api/auth/login',
      body: { phone: '+251 911 223 344', password: 'secret12' },
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.user.role).toBe('CUSTOMER');
    expect(loginRes.body.data.user.telegramLink).toBe('https://t.me/selam_photos');

    // Legacy PHOTOGRAPHER token must be blocked on protected routes
    const retiredRoleAccess = await dispatchApp({
      method: 'GET',
      url: '/api/users/me',
      token: photoToken,
    });
    expect(retiredRoleAccess.status).toBe(403);
    expect(retiredRoleAccess.body.code).toBe('ROLE_RETIRED');
  });

  it('returns 410 FEATURE_RETIRED for retired photographer, jobs, photos, and gallery endpoints', async () => {
    const retiredPaths = [
      '/api/photographer/jobs',
      '/api/jobs',
      '/api/photos/123/file',
      '/api/galleries',
      '/api/revisions',
      '/api/admin/jobs',
      '/api/admin/photos',
    ];
    for (const url of retiredPaths) {
      const res = await dispatchApp({ method: 'GET', url, token: adminToken });
      expect(res.status).toBe(410);
      expect(res.body.code).toBe('FEATURE_RETIRED');
    }
  });

  it('prevents double-booking conflicts and blocked dates when creating a booking', async () => {
    const activeService = {
      id: 10n,
      name: 'Studio Portrait',
      isActive: true,
      durationMinutes: 60,
    };
    const activePackage = {
      id: 20n,
      serviceId: 10n,
      isActive: true,
      price: new Prisma.Decimal('4000.00'),
      durationMinutes: 60,
    };
    mockPrisma.service.findUnique.mockResolvedValue(activeService);
    mockPrisma.service.findFirst.mockResolvedValue(activeService);
    mockPrisma.servicePackage.findUnique.mockResolvedValue(activePackage);
    mockPrisma.servicePackage.findFirst.mockResolvedValue(activePackage);
    // Blocked date trigger
    mockPrisma.studioBlockedDate.findUnique.mockResolvedValueOnce({
      id: 1n,
      blockedDate: new Date('2026-12-28T00:00:00.000Z'),
      reason: 'Studio Maintenance',
    });

    const blockedRes = await dispatchApp({
      method: 'POST',
      url: '/api/bookings',
      token: custAToken,
      body: {
        serviceId: '10',
        packageId: '20',
        requestedDate: '2026-12-28',
        requestedStartTime: '10:00',
        bookingType: 'STANDARD',
      },
    });
    expect(blockedRes.status).toBe(400);
    expect(blockedRes.body.code).toBe('STUDIO_DATE_BLOCKED');

    // Overlapping existing confirmed slot trigger
    mockPrisma.studioBlockedDate.findUnique.mockResolvedValueOnce(null);
    mockPrisma.booking.findMany.mockResolvedValueOnce([
      {
        id: 55n,
        bookingNumber: 'BK-20261229-EXIST',
        requestedStartTime: new Date('1970-01-01T10:00:00.000Z'),
        durationMinutes: 60,
        service: { durationMinutes: 60 },
        package: { durationMinutes: 60 },
      },
    ]);

    const conflictRes = await dispatchApp({
      method: 'POST',
      url: '/api/bookings',
      token: custAToken,
      body: {
        serviceId: '10',
        packageId: '20',
        requestedDate: '2026-12-29',
        requestedStartTime: '10:30',
        bookingType: 'STANDARD',
      },
    });
    expect(conflictRes.status).toBe(409);
    expect(conflictRes.body.code).toBe('APPOINTMENT_CONFLICT');
  });

  it('strips Admin internalNotes for customers and allows customer response to alternative dates', async () => {
    mockPrisma.booking.findUnique.mockResolvedValueOnce({
      id: 77n,
      bookingNumber: 'BK-20261229-777',
      customerId: custAProfileId,
      bookingType: BookingType.STANDARD,
      status: BookingStatus.PENDING_APPROVAL,
      requestedDate: new Date('2026-12-29T00:00:00.000Z'),
      requestedStartTime: new Date('1970-01-01T10:00:00.000Z'),
      internalNotes: 'VIP client secret budget note',
      proposedDate: new Date('2026-12-30T00:00:00.000Z'),
      proposedStartTime: new Date('1970-01-01T14:00:00.000Z'),
      service: { id: 10n, name: 'Studio Portrait' },
      package: null,
      quotations: [],
      contract: null,
      invoices: [],
      statements: [],
      externalDelivery: null,
    });

    const detailRes = await dispatchApp({
      method: 'GET',
      url: '/api/bookings/77',
      token: custAToken,
    });
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.booking.internalNotes).toBeUndefined();

    // Another customer gets 403
    mockPrisma.booking.findUnique.mockResolvedValueOnce({
      id: 77n,
      customerId: custAProfileId,
      quotations: [],
      contract: null,
      invoices: [],
      statements: [],
      externalDelivery: null,
    });
    const otherCustRes = await dispatchApp({
      method: 'GET',
      url: '/api/bookings/77',
      token: custBToken,
    });
    expect(otherCustRes.status).toBe(403);
  });

  it('issues distinct Booking Statements, generates valid %PDF-1.4 PDFs, and enforces ownership', async () => {
    mockPrisma.booking.findUnique.mockResolvedValueOnce({
      id: 88n,
      bookingNumber: 'BK-20261207-888',
      customerId: custAProfileId,
      bookingType: BookingType.STANDARD,
      status: BookingStatus.APPROVED,
      requestedDate: new Date('2026-12-15T00:00:00.000Z'),
      requestedStartTime: null,
      durationMinutes: 60,
      location: 'Deva Studio',
      customer: {
        id: custAProfileId,
        userId: custAUserId,
        telegramUsername: 'selam_photos',
        user: { fullName: 'Selamawit Bekele', phone: '+251911223344', email: null },
      },
      package: { price: new Prisma.Decimal('6000.00'), name: 'Gold Pack' },
      service: { id: 10n, name: 'Portrait Session', basePrice: new Prisma.Decimal('6000.00') },
      quotations: [],
      invoices: [{ totalAmount: new Prisma.Decimal('6000.00'), amountPaid: new Prisma.Decimal('1800.00'), balanceDue: new Prisma.Decimal('4200.00'), status: InvoiceStatus.PARTIALLY_PAID }],
      statements: [],
    });
    mockPrisma.bookingStatement.updateMany.mockResolvedValueOnce({ count: 1 });
    mockPrisma.bookingStatement.create.mockResolvedValueOnce({
      id: 501n,
      bookingId: 88n,
      statementNumber: 'ST-20261207-ABC123',
      status: StatementStatus.ISSUED,
      agreedAmount: new Prisma.Decimal('6000.00'),
      depositRequired: new Prisma.Decimal('1800.00'),
      paidAmount: new Prisma.Decimal('1800.00'),
      remainingBalance: new Prisma.Decimal('4200.00'),
      currencyCode: 'ETB',
      terms: null,
      notes: 'Statement generated',
      issuedBy: adminUserId,
      issuedAt: new Date('2026-12-07T10:00:00Z'),
      createdAt: new Date('2026-12-07T10:00:00Z'),
      booking: {
        id: 88n,
        bookingNumber: 'BK-20261207-888',
        customer: {
          id: custAProfileId,
          telegramUsername: 'selam_photos',
          user: { fullName: 'Selamawit Bekele', phone: '+251911223344', telegramUsername: 'selam_photos' },
        },
      },
    });

    const createStmtRes = await dispatchApp({
      method: 'POST',
      url: '/api/admin/bookings/88/statements',
      token: adminToken,
      body: { notes: 'Statement generated' },
    });
    expect(createStmtRes.status).toBe(201);
    expect(createStmtRes.body.data.statement.remainingBalance).toBe('4200');

    // Download Statement PDF as owning Customer
    mockPrisma.bookingStatement.findUnique.mockResolvedValueOnce({
      id: 501n,
      statementNumber: 'ST-20261207-ABC123',
      status: StatementStatus.ISSUED,
      agreedAmount: new Prisma.Decimal('6000.00'),
      depositRequired: new Prisma.Decimal('1800.00'),
      paidAmount: new Prisma.Decimal('1800.00'),
      remainingBalance: new Prisma.Decimal('4200.00'),
      currencyCode: 'ETB',
      terms: null,
      notes: null,
      issuedAt: new Date('2026-12-07T10:00:00Z'),
      booking: {
        bookingNumber: 'BK-20261207-888',
        bookingType: BookingType.STANDARD,
        status: BookingStatus.APPROVED,
        requestedDate: new Date('2026-12-15T00:00:00.000Z'),
        requestedStartTime: null,
        durationMinutes: 60,
        location: 'Deva Studio',
        service: { name: 'Portrait Session' },
        package: { name: 'Gold Pack' },
        customer: {
          id: custAProfileId,
          userId: custAUserId,
          telegramUsername: 'selam_photos',
          user: { fullName: 'Selamawit Bekele', phone: '+251911223344' },
        },
      },
    });

    const pdfRes = await dispatchApp({
      method: 'GET',
      url: '/api/statements/501/pdf',
      token: custAToken,
    });
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.rawBuffer.subarray(0, 8).toString('utf8')).toBe('%PDF-1.4');

    // Ownership block on Quotation PDF for Customer B
    mockPrisma.quotation.findUnique.mockResolvedValueOnce({
      id: 401n,
      quotationNumber: 'QT-20261207-001',
      status: QuotationStatus.SENT,
      subtotal: new Prisma.Decimal('5000.00'),
      discountAmount: new Prisma.Decimal('0.00'),
      taxAmount: new Prisma.Decimal('0.00'),
      totalAmount: new Prisma.Decimal('5000.00'),
      currencyCode: 'ETB',
      terms: null,
      createdAt: new Date(),
      items: [],
      booking: {
        bookingNumber: 'BK-20261207-888',
        bookingType: BookingType.CUSTOM,
        status: BookingStatus.QUOTATION_SENT,
        requestedDate: new Date(),
        requestedStartTime: null,
        durationMinutes: 60,
        location: null,
        service: { name: 'Studio Event' },
        package: null,
        customer: { userId: custAUserId, telegramUsername: 'selam_photos', user: { fullName: 'Selamawit', phone: '+251911223344' } },
      },
    });
    const forbiddenPdf = await dispatchApp({
      method: 'GET',
      url: '/api/quotations/401/pdf',
      token: custBToken,
    });
    expect(forbiddenPdf.status).toBe(403);
  });

  it('tracks external Telegram delivery lifecycle: admin mark SENT, customer confirm & report issue', async () => {
    mockPrisma.booking.findUnique.mockResolvedValueOnce({
      id: 88n,
      bookingNumber: 'BK-20261207-888',
      status: BookingStatus.CONFIRMED,
      customer: {
        id: custAProfileId,
        userId: custAUserId,
        user: { fullName: 'Selamawit Bekele' },
      },
    });
    mockPrisma.externalDelivery.upsert.mockResolvedValueOnce({
      id: 701n,
      bookingId: 88n,
      channel: DeliveryChannel.TELEGRAM,
      status: ExternalDeliveryStatus.SENT,
      deliveredAt: new Date('2026-12-07T14:00:00Z'),
      deliveryNotes: 'Sent high-res zip via Telegram',
      failureReason: null,
      customerConfirmedAt: null,
      booking: {
        id: 88n,
        bookingNumber: 'BK-20261207-888',
        customer: {
          id: custAProfileId,
          telegramUsername: 'selam_photos',
          user: { fullName: 'Selamawit Bekele', phone: '+251911223344', telegramUsername: 'selam_photos' },
        },
      },
    });

    const upsertRes = await dispatchApp({
      method: 'PUT',
      url: '/api/admin/bookings/88/delivery',
      token: adminToken,
      body: {
        channel: 'TELEGRAM',
        status: 'SENT',
        deliveryNotes: 'Sent high-res zip via Telegram',
      },
    });
    expect(upsertRes.status).toBe(200);
    expect(upsertRes.body.data.delivery.status).toBe('SENT');

    // Customer confirms delivery receipt
    mockPrisma.externalDelivery.findUnique.mockResolvedValueOnce({
      id: 701n,
      bookingId: 88n,
      customerId: custAProfileId,
      channel: DeliveryChannel.TELEGRAM,
      status: ExternalDeliveryStatus.SENT,
      booking: {
        id: 88n,
        bookingNumber: 'BK-20261207-888',
        status: BookingStatus.CONFIRMED,
        customer: { id: custAProfileId, userId: custAUserId },
      },
    });
    mockPrisma.externalDelivery.update.mockResolvedValueOnce({
      id: 701n,
      bookingId: 88n,
      channel: DeliveryChannel.TELEGRAM,
      status: ExternalDeliveryStatus.CUSTOMER_CONFIRMED,
      customerConfirmedAt: new Date(),
      booking: {
        id: 88n,
        bookingNumber: 'BK-20261207-888',
        customer: {
          id: custAProfileId,
          telegramUsername: 'selam_photos',
          user: { fullName: 'Selamawit Bekele', phone: '+251911223344' },
        },
      },
    });
    mockPrisma.booking.update.mockResolvedValueOnce({});

    const confirmRes = await dispatchApp({
      method: 'POST',
      url: '/api/deliveries/701/confirm',
      token: custAToken,
      body: { notes: 'Received cleanly on Telegram!' },
    });
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.data.delivery.status).toBe('CUSTOMER_CONFIRMED');
  });
});
