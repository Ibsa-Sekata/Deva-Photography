import { IncomingMessage, ServerResponse } from 'node:http';
import { Duplex } from 'node:stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BookingStatus, BookingType, ContractStatus, Prisma, QuotationStatus, UserRole } from '@prisma/client';

const {
  mockPrisma,
  mockCreateInvoiceInTx,
  mockRecordAuditLog,
  mockSafeDispatchNotifications,
} = vi.hoisted(() => {
  const prismaObj = {
    user: { findUnique: vi.fn(), findMany: vi.fn() },
    revokedToken: { findUnique: vi.fn() },
    customerProfile: { findUnique: vi.fn() },
    booking: {
      findMany: vi.fn(),
      count: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    quotation: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    contract: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    $transaction: vi.fn(),
  };
  return {
    mockPrisma: prismaObj,
    mockCreateInvoiceInTx: vi.fn(),
    mockRecordAuditLog: vi.fn(),
    mockSafeDispatchNotifications: vi.fn(),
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
    notifyActiveAdmins: vi.fn(),
  };
});
vi.mock('../services/billingPayment.service', async () => {
  const actual = await vi.importActual<typeof import('../services/billingPayment.service')>(
    '../services/billingPayment.service'
  );
  return {
    ...actual,
    createInvoiceInTx: mockCreateInvoiceInTx,
  };
});

import app from '../app';
import { signAccessToken } from '../utils/jwt';

async function dispatchApp(input: {
  method: string;
  url: string;
  token?: string;
  body?: unknown;
}): Promise<{ status: number; body: any }> {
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
  if (payload) {
    req.push(payload);
  }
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
      const raw = Buffer.concat(chunks).toString('utf8');
      let parsed: unknown = raw;
      try {
        parsed = raw ? JSON.parse(raw) : null;
      } catch {
        parsed = raw;
      }
      const result = origEnd(chunk as never, encoding as never, cb as never);
      resolve({ status: res.statusCode, body: parsed });
      return result;
    }) as typeof res.end;

    res.on('error', reject);
    app(req as never, res as never);
  });
}

describe('Customer Quotation Review & Acceptance Workflow (Unit)', () => {
  const custAUserId = 101n;
  const custBUserId = 102n;
  const custAProfileId = 201n;
  const custBProfileId = 202n;
  const bookingId = 301n;
  const sentQuoteId = 401n;
  const draftQuoteId = 402n;
  const contractId = 501n;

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

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockPrisma) => unknown) =>
      cb(mockPrisma)
    );
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
    mockPrisma.user.findUnique.mockImplementation(async ({ where }: { where: { id: bigint } }) => {
      if (where.id === custAUserId) {
        return {
          id: custAUserId,
          email: 'customera@test.local',
          fullName: 'Customer A',
          role: UserRole.CUSTOMER,
          isActive: true,
          mustChangePassword: false,
          tokenVersion: 1,
        };
      }
      if (where.id === custBUserId) {
        return {
          id: custBUserId,
          email: 'customerb@test.local',
          fullName: 'Customer B',
          role: UserRole.CUSTOMER,
          isActive: true,
          mustChangePassword: false,
          tokenVersion: 1,
        };
      }
      return null;
    });
    mockPrisma.customerProfile.findUnique.mockImplementation(
      async ({ where }: { where: { userId: bigint } }) => {
        if (where.userId === custAUserId) return { id: custAProfileId };
        if (where.userId === custBUserId) return { id: custBProfileId };
        return null;
      }
    );
    mockRecordAuditLog.mockResolvedValue(undefined);
    mockSafeDispatchNotifications.mockResolvedValue(undefined);
    mockCreateInvoiceInTx.mockResolvedValue({
      justIssued: true,
      invoice: {
        id: 601n,
        invoiceNumber: 'INV-20261206-111111',
        totalAmount: new Prisma.Decimal('12000.00'),
        currencyCode: 'ETB',
        status: 'ISSUED',
      },
    });
  });

  it('strips DRAFT quotations & contracts from customer booking list and detail responses', async () => {
    const sampleBooking = {
      id: bookingId,
      bookingNumber: 'BK-20261206-B14544',
      customerId: custAProfileId,
      bookingType: BookingType.CUSTOM,
      status: BookingStatus.QUOTATION_SENT,
      requestedDate: new Date('2027-01-20T00:00:00.000Z'),
      quotations: [
        { id: draftQuoteId, quotationNumber: 'QT-DRAFT', status: QuotationStatus.DRAFT, items: [] },
        { id: sentQuoteId, quotationNumber: 'QT-20261206-59148C', status: QuotationStatus.SENT, items: [] },
      ],
      contract: { id: contractId, contractNumber: 'CT-DRAFT', status: ContractStatus.DRAFT },
      invoices: [],
    };
    mockPrisma.booking.findMany.mockResolvedValue([sampleBooking]);
    mockPrisma.booking.count.mockResolvedValue(1);
    mockPrisma.booking.findUnique.mockResolvedValue(sampleBooking);

    const listRes = await dispatchApp({ method: 'GET', url: '/api/bookings', token: custAToken });
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.items).toHaveLength(1);
    expect(listRes.body.data.items[0].quotations).toHaveLength(1);
    expect(listRes.body.data.items[0].quotations[0].quotationNumber).toBe('QT-20261206-59148C');
    expect(listRes.body.data.items[0].contract).toBeNull();

    const detailRes = await dispatchApp({
      method: 'GET',
      url: `/api/bookings/${bookingId}`,
      token: custAToken,
    });
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.booking.quotations).toHaveLength(1);
    expect(detailRes.body.data.booking.contract).toBeNull();
  });

  it('blocks cross-customer quotation viewing/responding and rejects expired quotations', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({
      id: bookingId,
      customerId: custAProfileId,
    });
    const crossList = await dispatchApp({
      method: 'GET',
      url: `/api/bookings/${bookingId}/quotations`,
      token: custBToken,
    });
    expect(crossList.status).toBe(403);

    mockPrisma.quotation.findUnique.mockResolvedValue({
      id: sentQuoteId,
      quotationNumber: 'QT-20261206-59148C',
      bookingId,
      status: QuotationStatus.SENT,
      validUntil: new Date('2020-01-01T00:00:00.000Z'),
      preparedBy: 1n,
      booking: {
        id: bookingId,
        bookingNumber: 'BK-20261206-B14544',
        customerId: custAProfileId,
        contract: null,
      },
      items: [],
    });

    const crossRespond = await dispatchApp({
      method: 'POST',
      url: `/api/quotations/${sentQuoteId}/respond`,
      token: custBToken,
      body: { decision: 'ACCEPT' },
    });
    expect(crossRespond.status).toBe(403);

    const expiredRes = await dispatchApp({
      method: 'POST',
      url: `/api/quotations/${sentQuoteId}/respond`,
      token: custAToken,
      body: { decision: 'ACCEPT' },
    });
    expect(expiredRes.status).toBe(400);
    expect(expiredRes.body.code).toBe('QUOTATION_EXPIRED');
    expect(mockCreateInvoiceInTx).not.toHaveBeenCalled();
  });

  it('issues invoice immediately on quote acceptance when no unaccepted contract exists', async () => {
    const respondedAt = new Date();
    mockPrisma.quotation.findUnique.mockResolvedValue({
      id: sentQuoteId,
      quotationNumber: 'QT-20261206-59148C',
      bookingId,
      status: QuotationStatus.SENT,
      validUntil: new Date('2028-12-31T00:00:00.000Z'),
      preparedBy: 1n,
      booking: {
        id: bookingId,
        bookingNumber: 'BK-20261206-B14544',
        customerId: custAProfileId,
        contract: null,
      },
      items: [],
    });
    mockPrisma.quotation.update.mockResolvedValue({
      id: sentQuoteId,
      quotationNumber: 'QT-20261206-59148C',
      status: QuotationStatus.ACCEPTED,
      respondedAt,
      items: [],
    });
    mockPrisma.booking.update.mockResolvedValue({ id: bookingId, status: BookingStatus.QUOTATION_ACCEPTED });

    const res = await dispatchApp({
      method: 'POST',
      url: `/api/quotations/${sentQuoteId}/respond`,
      token: custAToken,
      body: { decision: 'ACCEPT' },
    });

    expect(res.status).toBe(200);
    expect(res.body.data.quotation.status).toBe('ACCEPTED');
    expect(res.body.data.quotation.respondedAt).toBeTruthy();
    expect(mockCreateInvoiceInTx).toHaveBeenCalledTimes(1);
    expect(mockCreateInvoiceInTx).toHaveBeenCalledWith(
      expect.objectContaining({
        bookingId,
        issueImmediately: true,
        advanceBookingStatus: false,
      })
    );
  });

  it('waits for SENT contract acceptance before issuing invoice when contract is required', async () => {
    mockPrisma.quotation.findUnique.mockResolvedValue({
      id: sentQuoteId,
      quotationNumber: 'QT-20261206-59148C',
      bookingId,
      status: QuotationStatus.SENT,
      validUntil: new Date('2028-12-31T00:00:00.000Z'),
      preparedBy: 1n,
      booking: {
        id: bookingId,
        bookingNumber: 'BK-20261206-B14544',
        customerId: custAProfileId,
        contract: { id: contractId, status: ContractStatus.SENT },
      },
      items: [],
    });
    mockPrisma.quotation.update.mockResolvedValue({
      id: sentQuoteId,
      quotationNumber: 'QT-20261206-59148C',
      status: QuotationStatus.ACCEPTED,
      respondedAt: new Date(),
      items: [],
    });
    mockPrisma.booking.update.mockResolvedValue({ id: bookingId, status: BookingStatus.QUOTATION_ACCEPTED });

    const quoteRes = await dispatchApp({
      method: 'POST',
      url: `/api/quotations/${sentQuoteId}/respond`,
      token: custAToken,
      body: { decision: 'ACCEPT' },
    });
    expect(quoteRes.status).toBe(200);
    expect(mockCreateInvoiceInTx).not.toHaveBeenCalled();

    mockPrisma.contract.findUnique.mockResolvedValue({
      id: contractId,
      bookingId,
      contractNumber: 'CT-20261206-1234',
      status: ContractStatus.SENT,
      createdBy: 1n,
      booking: {
        id: bookingId,
        bookingNumber: 'BK-20261206-B14544',
        bookingType: BookingType.CUSTOM,
        status: BookingStatus.QUOTATION_ACCEPTED,
        customerId: custAProfileId,
        quotations: [{ id: sentQuoteId, status: QuotationStatus.ACCEPTED }],
      },
    });
    mockPrisma.contract.update.mockResolvedValue({
      id: contractId,
      bookingId,
      contractNumber: 'CT-20261206-1234',
      status: ContractStatus.ACCEPTED,
      acceptedByCustomerAt: new Date(),
      updatedAt: new Date(),
    });

    const contractRes = await dispatchApp({
      method: 'POST',
      url: `/api/contracts/${contractId}/respond`,
      token: custAToken,
      body: { decision: 'ACCEPT' },
    });
    expect(contractRes.status).toBe(200);
    expect(mockCreateInvoiceInTx).toHaveBeenCalledTimes(1);
  });

  it('rejects quotation without creating an invoice and blocks duplicate responses', async () => {
    mockPrisma.quotation.findUnique.mockResolvedValue({
      id: sentQuoteId,
      quotationNumber: 'QT-20261206-59148C',
      bookingId,
      status: QuotationStatus.SENT,
      validUntil: null,
      preparedBy: 1n,
      booking: {
        id: bookingId,
        bookingNumber: 'BK-20261206-B14544',
        customerId: custAProfileId,
        contract: null,
      },
      items: [],
    });
    mockPrisma.quotation.update.mockResolvedValue({
      id: sentQuoteId,
      quotationNumber: 'QT-20261206-59148C',
      status: QuotationStatus.REJECTED,
      respondedAt: new Date(),
      items: [],
    });
    mockPrisma.booking.update.mockResolvedValue({ id: bookingId, status: BookingStatus.QUOTATION_REJECTED });

    const rejectRes = await dispatchApp({
      method: 'POST',
      url: `/api/quotations/${sentQuoteId}/respond`,
      token: custAToken,
      body: { decision: 'REJECT' },
    });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.quotation.status).toBe('REJECTED');
    expect(mockCreateInvoiceInTx).not.toHaveBeenCalled();

    mockPrisma.quotation.findUnique.mockResolvedValue({
      id: sentQuoteId,
      quotationNumber: 'QT-20261206-59148C',
      bookingId,
      status: QuotationStatus.REJECTED,
      validUntil: null,
      preparedBy: 1n,
      booking: {
        id: bookingId,
        bookingNumber: 'BK-20261206-B14544',
        customerId: custAProfileId,
        contract: null,
      },
      items: [],
    });

    const repeatRes = await dispatchApp({
      method: 'POST',
      url: `/api/quotations/${sentQuoteId}/respond`,
      token: custAToken,
      body: { decision: 'ACCEPT' },
    });
    expect(repeatRes.status).toBe(400);
    expect(repeatRes.body.code).toBe('INVALID_QUOTATION_STATUS');
  });
});
