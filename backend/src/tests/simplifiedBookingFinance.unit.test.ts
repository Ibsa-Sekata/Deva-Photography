import { IncomingMessage, ServerResponse } from 'node:http';
import { Duplex } from 'node:stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BookingStatus,
  BookingType,
  InvoiceStatus,
  PaymentStatus,
  Prisma,
  StatementStatus,
  UserRole,
} from '@prisma/client';

const {
  mockPrisma,
  mockRecordAuditLog,
  mockSafeDispatchNotifications,
  mockNotifyActiveAdmins,
} = vi.hoisted(() => {
  const prismaObj: any = {
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
    },
    revokedToken: { findUnique: vi.fn() },
    customerProfile: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
    },
    studioSetting: { findFirst: vi.fn() },
    booking: {
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    invoice: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    bookingStatement: {
      updateMany: vi.fn(),
      create: vi.fn(),
    },
    contract: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    $queryRaw: vi.fn(),
    $transaction: vi.fn(async (fn: any) => fn(prismaObj)),
  };

  return {
    mockPrisma: prismaObj,
    mockRecordAuditLog: vi.fn().mockResolvedValue(undefined),
    mockSafeDispatchNotifications: vi.fn().mockResolvedValue(undefined),
    mockNotifyActiveAdmins: vi.fn().mockResolvedValue(undefined),
  };
});

vi.mock('../config/prisma', () => ({ prisma: mockPrisma }));
vi.mock('../services/audit.service', () => ({ recordAuditLog: mockRecordAuditLog }));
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
import { computeBookingFinanceSummary } from '../services/booking.service';
import { signAccessToken } from '../utils/jwt';

async function dispatchApp(input: {
  method: string;
  url: string;
  token?: string;
  body?: unknown;
}): Promise<{ status: number; headers: Record<string, unknown>; rawBody: Buffer; body: any }> {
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
      const rawBody = Buffer.concat(chunks);
      const rawText = rawBody.toString('utf8');
      let parsed: unknown = rawText;
      try {
        parsed = rawText ? JSON.parse(rawText) : null;
      } catch {
        parsed = rawText;
      }
      const result = origEnd(chunk as never, encoding as never, cb as never);
      resolve({ status: res.statusCode, headers: res.getHeaders(), rawBody, body: parsed });
      return result;
    }) as typeof res.end;

    res.on('error', reject);
    app(req as never, res as never);
  });
}

describe('Simplified Booking Finance Workflow (Unit)', () => {
  const adminUserId = 1n;
  const custAUserId = 101n;
  const custAProfileId = 201n;
  const custBUserId = 102n;
  const custBProfileId = 202n;

  let adminToken: string;
  let custAToken: string;
  let custBToken: string;

  beforeEach(() => {
    vi.clearAllMocks();

    adminToken = signAccessToken({
      userId: adminUserId,
      role: UserRole.ADMIN,
      tokenVersion: 1,
    }).token;
    custAToken = signAccessToken({
      userId: custAUserId,
      role: UserRole.CUSTOMER,
      tokenVersion: 1,
    }).token;
    custBToken = signAccessToken({
      userId: custBUserId,
      role: UserRole.CUSTOMER,
      tokenVersion: 1,
    }).token;

    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
    mockPrisma.user.findUnique.mockImplementation(async ({ where }: any) => {
      if (where?.id === adminUserId) {
        return {
          id: adminUserId,
          role: UserRole.ADMIN,
          isActive: true,
          mustChangePassword: false,
          tokenVersion: 1,
          email: 'admin@deva.studio',
          fullName: 'Studio Admin',
        };
      }
      if (where?.id === custAUserId) {
        return {
          id: custAUserId,
          role: UserRole.CUSTOMER,
          isActive: true,
          mustChangePassword: false,
          tokenVersion: 1,
          email: 'a@test.et',
          fullName: 'Abebe Kebede',
        };
      }
      if (where?.id === custBUserId) {
        return {
          id: custBUserId,
          role: UserRole.CUSTOMER,
          isActive: true,
          mustChangePassword: false,
          tokenVersion: 1,
          email: 'b@test.et',
          fullName: 'Sara Tesfaye',
        };
      }
      return null;
    });

    mockPrisma.customerProfile.findUnique.mockImplementation(async ({ where }: any) => {
      if (where?.userId === custAUserId) return { id: custAProfileId, userId: custAUserId };
      if (where?.userId === custBUserId) return { id: custBProfileId, userId: custBUserId };
      return null;
    });

    mockPrisma.studioSetting.findFirst.mockResolvedValue({
      studioName: 'Deva Photography Studio',
      studioPhone: '+251911000000',
      studioEmail: 'hello@deva.studio',
      studioAddress: 'Addis Ababa',
      currencyCode: 'ETB',
      depositPercentage: new Prisma.Decimal('30.00'),
    });
  });

  it('computes payment summary using Decimal precision and APPROVED payments only', () => {
    const summary = computeBookingFinanceSummary(
      {
        status: BookingStatus.AWAITING_PAYMENT,
        invoices: [
          {
            status: InvoiceStatus.ISSUED,
            totalAmount: new Prisma.Decimal('10000.50'),
            amountPaid: new Prisma.Decimal('0.00'),
            currencyCode: 'ETB',
            payments: [
              { status: PaymentStatus.APPROVED, amount: new Prisma.Decimal('3500.25') },
              { status: PaymentStatus.UNDER_VERIFICATION, amount: new Prisma.Decimal('2000.00') },
              { status: PaymentStatus.REJECTED, amount: new Prisma.Decimal('1500.00') },
            ],
          },
          {
            status: InvoiceStatus.VOID,
            totalAmount: new Prisma.Decimal('5000.00'),
            amountPaid: new Prisma.Decimal('5000.00'),
            payments: [{ status: PaymentStatus.APPROVED, amount: new Prisma.Decimal('5000.00') }],
          },
        ],
      },
      { currencyCode: 'ETB', depositPercentage: new Prisma.Decimal('30.00') }
    );

    expect(summary.totalPrice?.toFixed(2)).toBe('10000.50');
    expect(summary.depositRequired?.toFixed(2)).toBe('3000.15');
    expect(summary.totalPaid.toFixed(2)).toBe('3500.25');
    expect(summary.remainingBalance?.toFixed(2)).toBe('6500.25');
    expect(summary.paymentStatus).toBe('PARTIALLY_PAID');
    expect(summary.canUpdatePrice).toBe(true);
    expect(summary.hasPendingPayments).toBe(true);
  });

  it('matches ETB 23,000 - 7,000 = 16,000 and avoids IEEE-754 float drift on decimals', () => {
    const partial = computeBookingFinanceSummary({
      status: BookingStatus.PARTIALLY_PAID,
      invoices: [
        {
          status: InvoiceStatus.PARTIALLY_PAID,
          totalAmount: new Prisma.Decimal('23000.00'),
          amountPaid: new Prisma.Decimal('0.00'),
          payments: [
            { status: PaymentStatus.APPROVED, amount: new Prisma.Decimal('7000.00') },
            { status: PaymentStatus.UNDER_VERIFICATION, amount: new Prisma.Decimal('16000.00') },
          ],
        },
      ],
    });
    expect(partial.totalPrice?.toFixed(2)).toBe('23000.00');
    expect(partial.totalPaid.toFixed(2)).toBe('7000.00');
    expect(partial.remainingBalance?.toFixed(2)).toBe('16000.00');
    expect(partial.paymentStatus).toBe('PARTIALLY_PAID');

    // Classic JS float drift check: 0.30 - (0.10 + 0.20) must be exact 0.00
    const floatProof = computeBookingFinanceSummary({
      status: BookingStatus.AWAITING_PAYMENT,
      invoices: [
        {
          status: InvoiceStatus.ISSUED,
          totalAmount: new Prisma.Decimal('1000.30'),
          amountPaid: new Prisma.Decimal('0.00'),
          payments: [
            { status: PaymentStatus.APPROVED, amount: new Prisma.Decimal('500.10') },
            { status: PaymentStatus.APPROVED, amount: new Prisma.Decimal('500.20') },
          ],
        },
      ],
    });
    expect(floatProof.totalPaid.toFixed(2)).toBe('1000.30');
    expect(floatProof.remainingBalance?.toFixed(2)).toBe('0.00');
    expect(floatProof.paymentStatus).toBe('PAID');

    // Unpaid custom booking with no agreed price yet must remain Unpaid with null totalPrice
    const unpricedCustom = computeBookingFinanceSummary({
      status: BookingStatus.APPROVED,
      bookingType: BookingType.CUSTOM,
      service: { basePrice: new Prisma.Decimal('5000.00') },
      invoices: [],
    });
    expect(unpricedCustom.totalPrice).toBeNull();
    expect(unpricedCustom.remainingBalance).toBeNull();
    expect(unpricedCustom.paymentStatus).toBe('UNPAID');
  });

  it('locks price editing after booking confirmation', () => {
    const confirmedSummary = computeBookingFinanceSummary({
      status: BookingStatus.CONFIRMED,
      invoices: [
        {
          status: InvoiceStatus.PAID,
          totalAmount: new Prisma.Decimal('5000.00'),
          amountPaid: new Prisma.Decimal('5000.00'),
          payments: [{ status: PaymentStatus.APPROVED, amount: new Prisma.Decimal('5000.00') }],
        },
      ],
    });

    expect(confirmedSummary.paymentStatus).toBe('PAID');
    expect(confirmedSummary.remainingBalance?.toFixed(2)).toBe('0.00');
    expect(confirmedSummary.canUpdatePrice).toBe(false);
  });

  it('allows ADMIN to update agreed price pre-confirmation with audit log and recalculation', async () => {
    const baseBooking = {
      id: 77n,
      bookingNumber: 'BK-TEST-77',
      bookingType: BookingType.CUSTOM,
      status: BookingStatus.AWAITING_PAYMENT,
      requestedDate: new Date('2026-12-20T00:00:00.000Z'),
      requestedStartTime: null,
      location: 'Studio A',
      customerId: custAProfileId,
      customer: {
        id: custAProfileId,
        userId: custAUserId,
        telegramUsername: 'abebe_k',
        user: { id: custAUserId, fullName: 'Abebe Kebede', email: null, phone: '+251911223344' },
      },
      service: { id: 1n, name: 'Wedding Photography', basePrice: null },
      package: null,
      quotations: [],
      contract: null,
      statements: [],
      invoices: [
        {
          id: 501n,
          invoiceNumber: 'INV-501',
          status: InvoiceStatus.PARTIALLY_PAID,
          totalAmount: new Prisma.Decimal('8000.00'),
          amountPaid: new Prisma.Decimal('3000.00'),
          balanceDue: new Prisma.Decimal('5000.00'),
          currencyCode: 'ETB',
          payments: [
            {
              id: 801n,
              status: PaymentStatus.APPROVED,
              amount: new Prisma.Decimal('3000.00'),
              receipts: [],
              verificationEvents: [],
            },
          ],
        },
      ],
    };

    const updatedBooking = {
      ...baseBooking,
      statements: [
        {
          id: 901n,
          status: StatementStatus.ISSUED,
          agreedAmount: new Prisma.Decimal('12000.00'),
          currencyCode: 'ETB',
        },
      ],
      invoices: [
        {
          ...baseBooking.invoices[0],
          totalAmount: new Prisma.Decimal('12000.00'),
          balanceDue: new Prisma.Decimal('9000.00'),
        },
      ],
    };

    mockPrisma.$queryRaw.mockResolvedValue([]);
    mockPrisma.booking.findUnique.mockResolvedValueOnce(baseBooking);
    mockPrisma.invoice.update.mockResolvedValueOnce(updatedBooking.invoices[0]);
    mockPrisma.booking.update.mockResolvedValueOnce(updatedBooking);
    mockPrisma.bookingStatement.updateMany.mockResolvedValueOnce({ count: 0 });
    mockPrisma.bookingStatement.create.mockResolvedValueOnce(updatedBooking.statements[0]);
    mockPrisma.booking.findUniqueOrThrow.mockResolvedValueOnce(updatedBooking);

    const res = await dispatchApp({
      method: 'PATCH',
      url: '/api/admin/bookings/77/agreed-price',
      token: adminToken,
      body: { agreedPrice: 12000, notes: 'Added extra studio hours' },
    });

    expect(res.status).toBe(200);
    expect(res.body.data.booking.financeSummary.totalPrice).toBe('12000');
    expect(res.body.data.booking.financeSummary.totalPaid).toBe('3000');
    expect(res.body.data.booking.financeSummary.remainingBalance).toBe('9000');
    expect(mockPrisma.invoice.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 501n },
        data: expect.objectContaining({
          totalAmount: new Prisma.Decimal('12000.00'),
          balanceDue: new Prisma.Decimal('9000.00'),
        }),
      })
    );
    expect(mockRecordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'BOOKING_AGREED_PRICE_UPDATED',
        entityId: 77n,
      })
    );
  });

  it('blocks agreed price reduction below already approved payments and rejects customer role', async () => {
    mockPrisma.$queryRaw.mockResolvedValue([]);
    mockPrisma.booking.findUnique.mockResolvedValueOnce({
      id: 77n,
      bookingNumber: 'BK-TEST-77',
      status: BookingStatus.PARTIALLY_PAID,
      customerId: custAProfileId,
      customer: { id: custAProfileId, userId: custAUserId, user: { fullName: 'Abebe', phone: '+251911223344' } },
      service: { name: 'Wedding', basePrice: null },
      package: null,
      quotations: [],
      contract: null,
      statements: [],
      invoices: [
        {
          id: 501n,
          status: InvoiceStatus.PARTIALLY_PAID,
          totalAmount: new Prisma.Decimal('8000.00'),
          amountPaid: new Prisma.Decimal('4000.00'),
          currencyCode: 'ETB',
          payments: [{ status: PaymentStatus.APPROVED, amount: new Prisma.Decimal('4000.00') }],
        },
      ],
    });

    const tooLow = await dispatchApp({
      method: 'PATCH',
      url: '/api/admin/bookings/77/agreed-price',
      token: adminToken,
      body: { agreedPrice: 3500 },
    });
    expect(tooLow.status).toBe(409);

    const custAttempt = await dispatchApp({
      method: 'PATCH',
      url: '/api/admin/bookings/77/agreed-price',
      token: custAToken,
      body: { agreedPrice: 5000 },
    });
    expect(custAttempt.status).toBe(403);
  });

  it('serves printable Booking Summary PDF only to ADMIN or owning CUSTOMER', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({
      id: 88n,
      bookingNumber: 'BK-PDF-88',
      status: BookingStatus.AWAITING_PAYMENT,
      bookingType: BookingType.STANDARD,
      requestedDate: new Date('2026-12-22T00:00:00.000Z'),
      requestedStartTime: null,
      location: 'Main Studio',
      customerId: custAProfileId,
      customer: {
        id: custAProfileId,
        userId: custAUserId,
        telegramUsername: 'abebe_k',
        user: { id: custAUserId, fullName: 'Abebe Kebede', email: null, phone: '+251911223344' },
      },
      service: { id: 1n, name: 'Portrait Session', basePrice: new Prisma.Decimal('4000.00') },
      package: null,
      quotations: [],
      contract: {
        id: 301n,
        contractNumber: 'CT-301',
        contractText: '50% deposit secures session slot.',
        status: 'ACCEPTED',
        acceptedByCustomerAt: new Date('2026-12-08T10:00:00.000Z'),
      },
      statements: [],
      invoices: [
        {
          id: 601n,
          invoiceNumber: 'INV-601',
          status: InvoiceStatus.PARTIALLY_PAID,
          totalAmount: new Prisma.Decimal('4000.00'),
          amountPaid: new Prisma.Decimal('1500.00'),
          currencyCode: 'ETB',
          payments: [
            {
              id: 701n,
              amount: new Prisma.Decimal('1500.00'),
              currencyCode: 'ETB',
              bankName: 'CBE',
              transactionReference: 'FT9988',
              transferDate: new Date('2026-12-08T00:00:00.000Z'),
              status: PaymentStatus.APPROVED,
              receipts: [],
              verificationEvents: [],
            },
          ],
        },
      ],
    });

    const ownerPdf = await dispatchApp({
      method: 'GET',
      url: '/api/bookings/88/summary/pdf',
      token: custAToken,
    });
    expect(ownerPdf.status).toBe(200);
    expect(ownerPdf.headers['content-type']).toBe('application/pdf');
    expect(ownerPdf.rawBody.subarray(0, 5).toString('utf8')).toBe('%PDF-');

    const adminPdf = await dispatchApp({
      method: 'GET',
      url: '/api/bookings/88/summary/pdf',
      token: adminToken,
    });
    expect(adminPdf.status).toBe(200);

    const otherCust = await dispatchApp({
      method: 'GET',
      url: '/api/bookings/88/summary/pdf',
      token: custBToken,
    });
    expect(otherCust.status).toBe(403);
  });

  it('rejects removed package endpoints with 404 while allowing direct service booking without packageId', async () => {
    const pkgGet = await dispatchApp({
      method: 'GET',
      url: '/api/admin/packages/1',
      token: adminToken,
    });
    expect(pkgGet.status).toBe(404);

    const activeService = {
      id: 12n,
      name: 'Editorial Session',
      isActive: true,
      basePrice: new Prisma.Decimal('4500.00'),
      durationMinutes: 90,
    };
    mockPrisma.service = { findFirst: vi.fn().mockResolvedValueOnce(activeService) };
    mockPrisma.studioBlockedDate = { findUnique: vi.fn().mockResolvedValueOnce(null) };
    mockPrisma.booking.findMany.mockResolvedValueOnce([]);
    mockPrisma.booking.create = vi.fn().mockResolvedValueOnce({
      id: 99n,
      bookingNumber: 'BK-DIRECT-99',
      customerId: custAProfileId,
      serviceId: 12n,
      packageId: null,
      bookingType: BookingType.CUSTOM,
      status: BookingStatus.PENDING_APPROVAL,
      requestedDate: new Date('2027-01-15T00:00:00.000Z'),
      requestedStartTime: null,
      durationMinutes: 90,
      location: 'Main Studio',
      customerRequirements: 'No package selected',
      agreedPrice: null,
      createdAt: new Date('2026-12-10T10:00:00.000Z'),
      updatedAt: new Date('2026-12-10T10:00:00.000Z'),
      customer: {
        id: custAProfileId,
        userId: custAUserId,
        telegramUsername: 'abebe_k',
        user: { id: custAUserId, fullName: 'Abebe Kebede', email: null, phone: '+251911223344' },
      },
      service: activeService,
      package: null,
      quotations: [],
      contract: null,
      statements: [],
      invoices: [],
    });

    const bookingRes = await dispatchApp({
      method: 'POST',
      url: '/api/bookings',
      token: custAToken,
      body: {
        serviceId: '12',
        requestedDate: '2027-01-15',
        location: 'Main Studio',
        customerRequirements: 'No package selected',
      },
    });
    expect(bookingRes.status).toBe(201);
    expect(mockPrisma.booking.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          serviceId: 12n,
          packageId: null,
        }),
      })
    );
  });

  it('requires explicit confirmation and computes itemQuantity * pricePerItem using Decimal without auto-creating invoices', async () => {
    const unconfirmedRes = await dispatchApp({
      method: 'POST',
      url: '/api/admin/bookings/99/final-price',
      token: adminToken,
      body: {
        quantity: 10,
        pricePerItem: 300,
        confirm: false,
      },
    });
    expect(unconfirmedRes.status).toBe(400);

    const bookingRow = {
      id: 99n,
      bookingNumber: 'BK-99',
      bookingType: BookingType.STANDARD,
      status: BookingStatus.APPROVED,
      itemQuantity: null,
      pricePerItem: null,
      calculatedTotal: null,
      agreedPrice: null,
      priceAdjustmentReason: null,
      priceConfirmedAt: null,
      customerId: custAProfileId,
      customer: {
        id: custAProfileId,
        userId: custAUserId,
        telegramUsername: 'abebe_k',
        user: { id: custAUserId, fullName: 'Abebe Kebede', email: null, phone: '+251911223344' },
      },
      service: { id: 12n, name: 'Editorial Session', basePrice: new Prisma.Decimal('4500.00') },
      package: null,
      quotations: [],
      contract: null,
      statements: [],
      invoices: [],
    };
    const savedRow = {
      ...bookingRow,
      itemQuantity: 10,
      pricePerItem: new Prisma.Decimal('300.00'),
      calculatedTotal: new Prisma.Decimal('3000.00'),
      agreedPrice: new Prisma.Decimal('2850.55'),
      priceAdjustmentReason: 'Repeat client discount',
      priceConfirmedAt: new Date('2026-12-10T10:00:00.000Z'),
    };

    mockPrisma.$queryRaw.mockResolvedValue([]);
    mockPrisma.booking.findUnique.mockResolvedValueOnce(bookingRow);
    mockPrisma.booking.update.mockResolvedValueOnce(savedRow);
    mockPrisma.booking.findUniqueOrThrow.mockResolvedValueOnce(savedRow);

    const res = await dispatchApp({
      method: 'POST',
      url: '/api/admin/bookings/99/final-price',
      token: adminToken,
      body: {
        quantity: 10,
        pricePerItem: 300,
        finalAgreedPrice: 2850.55,
        adjustmentReason: 'Repeat client discount',
        confirm: true,
      },
    });

    expect(res.status).toBe(200);
    expect(res.body.data.booking.financeSummary.itemQuantity).toBe(10);
    expect(res.body.data.booking.financeSummary.pricePerItem).toBe('300');
    expect(res.body.data.booking.financeSummary.calculatedTotal).toBe('3000');
    expect(res.body.data.booking.financeSummary.totalPrice).toBe('2850.55');
    expect(res.body.data.booking.financeSummary.hasActiveInvoice).toBe(false);
    expect(mockRecordAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'BOOKING_FINAL_PRICE_CONFIRMED',
        entityId: 99n,
        newValues: expect.objectContaining({
          itemQuantity: 10,
          pricePerItem: '300.00',
          calculatedTotal: '3000.00',
          agreedPrice: '2850.55',
          adjustmentReason: 'Repeat client discount',
        }),
      })
    );
  });
});
