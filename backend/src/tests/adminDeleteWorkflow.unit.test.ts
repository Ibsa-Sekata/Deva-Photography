import { IncomingMessage, ServerResponse } from 'node:http';
import { Duplex } from 'node:stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BookingStatus,
  BookingType,
  ContractStatus,
  DeliveryChannel,
  ExpenseStatus,
  ExternalDeliveryStatus,
  InvoiceStatus,
  PaymentStatus,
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
  mockRemovePrivateFile,
  mockRemovePrivateFiles,
} = vi.hoisted(() => {
  const prismaObj = {
    user: {
      findUnique: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    revokedToken: {
      findUnique: vi.fn(),
      deleteMany: vi.fn(),
    },
    passwordResetToken: {
      deleteMany: vi.fn(),
    },
    customerProfile: {
      delete: vi.fn(),
    },
    photographerProfile: {
      delete: vi.fn(),
    },
    studioSetting: {
      updateMany: vi.fn(),
    },
    studioBlockedDate: {
      updateMany: vi.fn(),
    },
    booking: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    quotation: {
      findUnique: vi.fn(),
      count: vi.fn(),
      updateMany: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    contract: {
      findUnique: vi.fn(),
      count: vi.fn(),
      updateMany: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    invoice: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    bookingStatement: {
      findUnique: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    payment: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      aggregate: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    paymentReceipt: {
      findMany: vi.fn(),
      count: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    paymentVerificationEvent: {
      count: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    externalDelivery: {
      findUnique: vi.fn(),
      count: vi.fn(),
      updateMany: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    photographyJob: {
      findMany: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    jobAssignment: {
      count: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    gallery: {
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    photoAsset: {
      findMany: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    photoVersion: {
      findMany: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    photoSelection: {
      deleteMany: vi.fn(),
    },
    revisionRequest: {
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    feedback: {
      findUnique: vi.fn(),
      count: vi.fn(),
      updateMany: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    service: {
      findUnique: vi.fn(),
      delete: vi.fn(),
    },
    servicePackage: {
      findUnique: vi.fn(),
      count: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    studioBankAccount: {
      findUnique: vi.fn(),
      delete: vi.fn(),
    },
    expense: {
      findUnique: vi.fn(),
      count: vi.fn(),
      updateMany: vi.fn(),
      delete: vi.fn(),
    },
    notification: {
      findUnique: vi.fn(),
      count: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
    auditLog: {
      count: vi.fn(),
      updateMany: vi.fn(),
    },
    $queryRaw: vi.fn(),
    $transaction: vi.fn(),
  };

  return {
    mockPrisma: prismaObj,
    mockRecordAuditLog: vi.fn(),
    mockSafeDispatchNotifications: vi.fn(),
    mockNotifyActiveAdmins: vi.fn(),
    mockRemovePrivateFile: vi.fn().mockResolvedValue(true),
    mockRemovePrivateFiles: vi.fn().mockResolvedValue({ deletedCount: 0, failedPaths: [] }),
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
vi.mock('../utils/upload', async () => {
  const actual = await vi.importActual<typeof import('../utils/upload')>(
    '../utils/upload'
  );
  return {
    ...actual,
    removePrivateFile: mockRemovePrivateFile,
    removePrivateFiles: mockRemovePrivateFiles,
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

describe('Admin Complete Cascading Permanent Deletion Workflow (Unit)', () => {
  const primaryAdminId = 1n;
  const secondaryAdminId = 2n;
  const customerUserId = 101n;
  const customerProfileId = 201n;
  let adminToken: string;
  let secondaryAdminToken: string;
  let customerToken: string;

  beforeEach(() => {
    vi.clearAllMocks();

    adminToken = signAccessToken({
      userId: primaryAdminId,
      role: UserRole.ADMIN,
      tokenVersion: 1,
    }).token;
    secondaryAdminToken = signAccessToken({
      userId: secondaryAdminId,
      role: UserRole.ADMIN,
      tokenVersion: 1,
    }).token;
    customerToken = signAccessToken({
      userId: customerUserId,
      role: UserRole.CUSTOMER,
      tokenVersion: 1,
    }).token;

    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
    mockPrisma.$queryRaw.mockResolvedValue([{ id: 1n }]);
    mockPrisma.$transaction.mockImplementation(
      async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma)
    );
    mockRemovePrivateFile.mockResolvedValue(true);
    mockRemovePrivateFiles.mockResolvedValue({ deletedCount: 0, failedPaths: [] });

    // Default safe empty/zero returns for cascade deleteMany & findMany helpers
    for (const key of [
      'revokedToken',
      'passwordResetToken',
      'booking',
      'quotation',
      'contract',
      'invoice',
      'bookingStatement',
      'payment',
      'paymentReceipt',
      'paymentVerificationEvent',
      'externalDelivery',
      'photographyJob',
      'jobAssignment',
      'gallery',
      'photoAsset',
      'photoVersion',
      'photoSelection',
      'revisionRequest',
      'feedback',
      'servicePackage',
      'notification',
    ] as const) {
      const target = mockPrisma[key] as Record<string, ReturnType<typeof vi.fn>>;
      if (target.deleteMany) target.deleteMany.mockResolvedValue({ count: 0 });
      if (target.updateMany) target.updateMany.mockResolvedValue({ count: 0 });
      if (target.findMany) target.findMany.mockResolvedValue([]);
      if (target.count) target.count.mockResolvedValue(0);
    }
    mockPrisma.auditLog.updateMany.mockResolvedValue({ count: 0 });
    mockPrisma.studioSetting.updateMany.mockResolvedValue({ count: 0 });
    mockPrisma.studioBlockedDate.updateMany.mockResolvedValue({ count: 0 });
    mockPrisma.expense.updateMany.mockResolvedValue({ count: 0 });

    mockPrisma.user.findUnique.mockImplementation(async ({ where }: { where: { id?: bigint } }) => {
      if (where?.id === primaryAdminId) {
        return {
          id: primaryAdminId,
          fullName: 'Studio Owner Admin',
          phone: '+251911000001',
          email: 'admin@deva.test',
          role: UserRole.ADMIN,
          isActive: true,
          mustChangePassword: false,
          tokenVersion: 1,
          customerProfile: null,
          photographerProfile: null,
        };
      }
      if (where?.id === secondaryAdminId) {
        return {
          id: secondaryAdminId,
          fullName: 'Operations Admin',
          phone: '+251911000002',
          email: 'ops@deva.test',
          role: UserRole.ADMIN,
          isActive: true,
          mustChangePassword: false,
          tokenVersion: 1,
          customerProfile: null,
          photographerProfile: null,
        };
      }
      if (where?.id === customerUserId) {
        return {
          id: customerUserId,
          fullName: 'Customer One',
          phone: '+251911000101',
          email: 'cust@deva.test',
          role: UserRole.CUSTOMER,
          isActive: true,
          mustChangePassword: false,
          tokenVersion: 1,
          customerProfile: { id: customerProfileId, userId: customerUserId, telegramUsername: 'cust_one' },
          photographerProfile: null,
        };
      }
      return null;
    });
  });

  describe('Role Authorization Guard', () => {
    it('blocks CUSTOMER role with 403 FORBIDDEN on all Admin DELETE and delete-summary routes', async () => {
      const endpoints = [
        { method: 'GET', url: '/api/admin/users/101/delete-summary' },
        { method: 'GET', url: '/api/admin/bookings/50/delete-summary' },
        { method: 'GET', url: '/api/admin/invoices/60/delete-summary' },
        { method: 'GET', url: '/api/admin/payments/70/delete-summary' },
        { method: 'GET', url: '/api/admin/services/10/delete-summary' },
        { method: 'GET', url: '/api/admin/packages/11/delete-summary' },
        { method: 'DELETE', url: '/api/admin/users/101' },
        { method: 'DELETE', url: '/api/admin/bookings/50' },
        { method: 'DELETE', url: '/api/admin/appointments/50' },
        { method: 'DELETE', url: '/api/admin/services/10' },
        { method: 'DELETE', url: '/api/admin/packages/11' },
        { method: 'DELETE', url: '/api/admin/bank-accounts/3' },
        { method: 'DELETE', url: '/api/admin/statements/20' },
        { method: 'DELETE', url: '/api/admin/quotations/30' },
        { method: 'DELETE', url: '/api/admin/contracts/40' },
        { method: 'DELETE', url: '/api/admin/invoices/60' },
        { method: 'DELETE', url: '/api/admin/payments/70' },
        { method: 'DELETE', url: '/api/admin/deliveries/80' },
        { method: 'DELETE', url: '/api/admin/expenses/90' },
        { method: 'DELETE', url: '/api/admin/feedback/95' },
      ];

      for (const ep of endpoints) {
        const res = await dispatchApp({ method: ep.method, url: ep.url, token: customerToken });
        expect(res.status).toBe(403);
      }
    });
  });

  describe('Security Protections & Complete Cascading Customer Deletion', () => {
    it('rejects self-deletion with 403 CANNOT_DELETE_SELF', async () => {
      const res = await dispatchApp({
        method: 'DELETE',
        url: '/api/admin/users/2',
        token: secondaryAdminToken,
      });
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('CANNOT_DELETE_SELF');
    });

    it('rejects deleting primary initial admin id=1 with 403 PRIMARY_ADMIN_PROTECTED', async () => {
      const res = await dispatchApp({
        method: 'DELETE',
        url: '/api/admin/users/1',
        token: secondaryAdminToken,
      });
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('PRIMARY_ADMIN_PROTECTED');
    });

    it('rejects deleting last active admin with 409 LAST_ADMIN_PROTECTED', async () => {
      mockPrisma.user.count.mockResolvedValue(1);
      const res = await dispatchApp({
        method: 'DELETE',
        url: '/api/admin/users/2',
        token: adminToken,
      });
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('LAST_ADMIN_PROTECTED');
    });

    it('returns live dependency summary for customer delete confirmation', async () => {
      mockPrisma.booking.findMany.mockResolvedValueOnce([
        { id: 50n, requestedStartTime: new Date('2026-12-20T10:00:00Z') },
        { id: 51n, requestedStartTime: null },
      ]);
      mockPrisma.notification.count.mockResolvedValueOnce(4);
      mockPrisma.invoice.findMany.mockResolvedValueOnce([{ id: 60n }]);
      mockPrisma.payment.findMany.mockResolvedValueOnce([{ id: 70n }]);
      mockPrisma.bookingStatement.count.mockResolvedValueOnce(1);
      mockPrisma.quotation.count.mockResolvedValueOnce(1);
      mockPrisma.contract.count.mockResolvedValueOnce(1);
      mockPrisma.externalDelivery.count.mockResolvedValueOnce(1);
      mockPrisma.feedback.count.mockResolvedValueOnce(1);
      mockPrisma.paymentReceipt.count.mockResolvedValueOnce(2);
      mockPrisma.paymentVerificationEvent.count.mockResolvedValueOnce(1);

      const res = await dispatchApp({
        method: 'GET',
        url: '/api/admin/users/101/delete-summary',
        token: adminToken,
      });

      expect(res.status).toBe(200);
      expect(res.body.data.counts).toMatchObject({
        bookings: 2,
        appointments: 1,
        invoices: 1,
        payments: 1,
        receipts: 2,
        paymentVerificationEvents: 1,
        statements: 1,
        quotations: 1,
        contracts: 1,
        externalDeliveries: 1,
        feedback: 1,
        notifications: 4,
      });
    });

    it('permanently cascades customer account deletion across bookings, invoices, payments, receipts, events, statements, quotations, contracts, deliveries, feedback, anonymizes audit logs, and records Admin deletion audit log', async () => {
      mockPrisma.booking.findMany
        .mockResolvedValueOnce([{ id: 50n }, { id: 51n }]) // adminUser.service customerBookings query
        .mockResolvedValueOnce([
          { id: 50n, requestedStartTime: new Date('2026-12-20T10:00:00Z') },
          { id: 51n, requestedStartTime: null },
        ]); // deleteBookingSubtreesInTx
      mockPrisma.invoice.findMany.mockResolvedValueOnce([{ id: 60n }]);
      mockPrisma.payment.findMany
        .mockResolvedValueOnce([{ id: 70n }]) // deleteInvoiceSubtreesInTx
        .mockResolvedValueOnce([]); // strayPayments
      mockPrisma.paymentReceipt.findMany.mockResolvedValueOnce([
        { id: 901n, filePath: 'receipts/cust-101-r1.jpg' },
      ]);
      mockPrisma.paymentVerificationEvent.deleteMany.mockResolvedValueOnce({ count: 1 });
      mockPrisma.paymentReceipt.deleteMany.mockResolvedValueOnce({ count: 1 });
      mockPrisma.payment.deleteMany.mockResolvedValueOnce({ count: 1 });
      mockPrisma.invoice.deleteMany.mockResolvedValueOnce({ count: 1 });
      mockPrisma.bookingStatement.deleteMany.mockResolvedValueOnce({ count: 1 });
      mockPrisma.externalDelivery.deleteMany
        .mockResolvedValueOnce({ count: 1 })
        .mockResolvedValueOnce({ count: 0 });
      mockPrisma.feedback.deleteMany
        .mockResolvedValueOnce({ count: 1 })
        .mockResolvedValueOnce({ count: 0 });
      mockPrisma.contract.deleteMany.mockResolvedValueOnce({ count: 1 });
      mockPrisma.quotation.deleteMany.mockResolvedValueOnce({ count: 1 });
      mockPrisma.booking.deleteMany.mockResolvedValueOnce({ count: 2 });
      mockPrisma.notification.deleteMany.mockResolvedValueOnce({ count: 3 });

      const res = await dispatchApp({
        method: 'DELETE',
        url: '/api/admin/users/101',
        token: adminToken,
      });

      expect(res.status).toBe(200);
      expect(res.body.data.deletedUserId).toBe('101');
      expect(res.body.data.deletedCounts).toMatchObject({
        bookings: 2,
        appointments: 1,
        invoices: 1,
        payments: 1,
        receipts: 1,
        paymentVerificationEvents: 1,
        notifications: 3,
      });
      expect(mockPrisma.auditLog.updateMany).toHaveBeenCalledWith({
        where: { userId: 101n },
        data: { userId: null },
      });
      expect(mockPrisma.customerProfile.delete).toHaveBeenCalledWith({ where: { id: 201n } });
      expect(mockPrisma.user.delete).toHaveBeenCalledWith({ where: { id: 101n } });
      expect(mockRemovePrivateFiles).toHaveBeenCalledWith(
        ['receipts/cust-101-r1.jpg'],
        expect.objectContaining({ context: 'delete-user:101' })
      );
      expect(mockRecordAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: primaryAdminId,
          action: 'ADMIN_USER_DELETED',
          entityType: 'users',
          entityId: 101n,
          oldValues: expect.objectContaining({
            fullName: 'Customer One',
            phone: '+251911000101',
            deletionType: 'CASCADING_PERMANENT_DELETE',
          }),
        })
      );
    });
  });

  describe('Cascading Bookings & Appointments Deletion', () => {
    it('permanently deletes a booking WITH issued/paid invoices, approved payments, verification events, receipts, statements, quotations, contracts, deliveries & feedback', async () => {
      mockPrisma.booking.findUnique.mockResolvedValueOnce({
        id: 50n,
        bookingNumber: 'BK-PAID-50',
        status: BookingStatus.CONFIRMED,
        bookingType: BookingType.CUSTOM,
        requestedDate: new Date('2026-12-20T00:00:00Z'),
        customer: { user: { fullName: 'Customer One', phone: '+251911000101' } },
      });
      mockPrisma.booking.findMany.mockResolvedValueOnce([
        { id: 50n, requestedStartTime: new Date('2026-12-20T10:00:00Z') },
      ]);
      mockPrisma.invoice.findMany.mockResolvedValueOnce([{ id: 60n }]);
      mockPrisma.payment.findMany.mockResolvedValueOnce([{ id: 70n }]);
      mockPrisma.paymentReceipt.findMany.mockResolvedValueOnce([
        { id: 902n, filePath: 'receipts/bk-50-receipt.pdf' },
      ]);
      mockPrisma.booking.deleteMany.mockResolvedValueOnce({ count: 1 });
      mockPrisma.invoice.deleteMany.mockResolvedValueOnce({ count: 1 });
      mockPrisma.payment.deleteMany.mockResolvedValueOnce({ count: 1 });
      mockPrisma.paymentReceipt.deleteMany.mockResolvedValueOnce({ count: 1 });
      mockPrisma.paymentVerificationEvent.deleteMany.mockResolvedValueOnce({ count: 2 });

      const res = await dispatchApp({
        method: 'DELETE',
        url: '/api/admin/bookings/50',
        token: adminToken,
      });

      expect(res.status).toBe(200);
      expect(res.body.data.bookingNumber).toBe('BK-PAID-50');
      expect(mockPrisma.booking.deleteMany).toHaveBeenCalledWith({ where: { id: { in: [50n] } } });
      expect(mockRemovePrivateFiles).toHaveBeenCalledWith(
        ['receipts/bk-50-receipt.pdf'],
        expect.objectContaining({ context: 'delete-booking:50' })
      );
      expect(mockRecordAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'BOOKING_DELETED', entityId: 50n })
      );
    });

    it('clears and cancels even a completed/paid booking appointment without blocking 409', async () => {
      mockPrisma.booking.findUnique.mockResolvedValueOnce({
        id: 52n,
        bookingNumber: 'BK-2026-003',
        status: BookingStatus.COMPLETED,
        requestedDate: new Date('2026-12-22T00:00:00Z'),
        requestedStartTime: new Date('2026-12-22T10:00:00Z'),
      });
      mockPrisma.booking.update.mockResolvedValueOnce({
        id: 52n,
        bookingNumber: 'BK-2026-003',
        status: BookingStatus.CANCELLED,
        requestedStartTime: null,
        customer: { user: { telegramUsername: 'cust_one' } },
      });

      const res = await dispatchApp({
        method: 'DELETE',
        url: '/api/admin/appointments/52',
        token: adminToken,
      });

      expect(res.status).toBe(200);
      expect(mockRecordAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'APPOINTMENT_DELETED', entityId: 52n })
      );
    });
  });

  describe('Cascading Invoices, Payments, Statements, Quotations & Contracts Deletion', () => {
    it('permanently deletes a PAID invoice with payments, events & receipts, cleans files, and syncs booking status', async () => {
      mockPrisma.invoice.findUnique.mockResolvedValueOnce({
        id: 62n,
        bookingId: 51n,
        invoiceNumber: 'INV-PAID-62',
        status: InvoiceStatus.PAID,
        totalAmount: new Prisma.Decimal('5000.00'),
        amountPaid: new Prisma.Decimal('5000.00'),
      });
      mockPrisma.payment.findMany.mockResolvedValueOnce([{ id: 72n }]);
      mockPrisma.paymentReceipt.findMany.mockResolvedValueOnce([
        { id: 903n, filePath: 'receipts/inv-62.jpg' },
      ]);
      mockPrisma.paymentVerificationEvent.deleteMany.mockResolvedValueOnce({ count: 1 });
      mockPrisma.paymentReceipt.deleteMany.mockResolvedValueOnce({ count: 1 });
      mockPrisma.payment.deleteMany.mockResolvedValueOnce({ count: 1 });
      mockPrisma.invoice.deleteMany.mockResolvedValueOnce({ count: 1 });
      // syncBookingStatusAfterInvoiceDeletionInTx lookup
      mockPrisma.booking.findUnique.mockResolvedValueOnce({
        id: 51n,
        status: BookingStatus.CONFIRMED,
        bookingType: BookingType.STANDARD,
        invoices: [],
        quotations: [],
        contract: null,
      });

      const res = await dispatchApp({
        method: 'DELETE',
        url: '/api/admin/invoices/62',
        token: adminToken,
      });

      expect(res.status).toBe(200);
      expect(res.body.data.invoiceNumber).toBe('INV-PAID-62');
      expect(mockPrisma.booking.update).toHaveBeenCalledWith({
        where: { id: 51n },
        data: { status: BookingStatus.APPROVED },
      });
      expect(mockRemovePrivateFiles).toHaveBeenCalledWith(
        ['receipts/inv-62.jpg'],
        expect.objectContaining({ context: 'delete-invoice:62' })
      );
    });

    it('permanently deletes an APPROVED verified payment with receipts/events and recalculates invoice balanceDue', async () => {
      mockPrisma.payment.findUnique.mockResolvedValueOnce({
        id: 71n,
        invoiceId: 63n,
        status: PaymentStatus.APPROVED,
        amount: new Prisma.Decimal('5000.00'),
        bankName: 'CBE',
        transactionReference: 'REF-APP-71',
        invoice: { id: 63n, invoiceNumber: 'INV-63' },
      });
      mockPrisma.paymentReceipt.findMany.mockResolvedValueOnce([
        { id: 904n, filePath: 'receipts/pmt-71.jpg' },
      ]);
      mockPrisma.paymentVerificationEvent.deleteMany.mockResolvedValueOnce({ count: 1 });
      mockPrisma.paymentReceipt.deleteMany.mockResolvedValueOnce({ count: 1 });
      mockPrisma.payment.deleteMany.mockResolvedValueOnce({ count: 1 });
      // recalculateInvoiceAndBookingAfterPaymentChangeInTx
      mockPrisma.invoice.findUnique.mockResolvedValueOnce({
        id: 63n,
        totalAmount: new Prisma.Decimal('5000.00'),
        status: InvoiceStatus.PAID,
        booking: { id: 52n, status: BookingStatus.CONFIRMED },
      });
      mockPrisma.payment.aggregate.mockResolvedValueOnce({
        _sum: { amount: new Prisma.Decimal('0.00') },
      });

      const res = await dispatchApp({
        method: 'DELETE',
        url: '/api/admin/payments/71',
        token: adminToken,
      });

      expect(res.status).toBe(200);
      expect(mockPrisma.invoice.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 63n },
          data: expect.objectContaining({
            status: InvoiceStatus.ISSUED,
            balanceDue: new Prisma.Decimal('5000.00'),
          }),
        })
      );
      expect(mockRemovePrivateFiles).toHaveBeenCalledWith(
        ['receipts/pmt-71.jpg'],
        expect.objectContaining({ context: 'delete-payment:71' })
      );
    });

    it('permanently deletes ACCEPTED quotations, ACCEPTED contracts, and financially-linked statements', async () => {
      mockPrisma.quotation.findUnique.mockResolvedValueOnce({
        id: 30n,
        bookingId: 51n,
        quotationNumber: 'QT-ACC-30',
        status: QuotationStatus.ACCEPTED,
        totalAmount: new Prisma.Decimal('10000'),
        booking: {
          status: BookingStatus.QUOTATION_ACCEPTED,
          quotations: [{ id: 30n, status: QuotationStatus.ACCEPTED }],
        },
      });
      const qRes = await dispatchApp({
        method: 'DELETE',
        url: '/api/admin/quotations/30',
        token: adminToken,
      });
      expect(qRes.status).toBe(200);
      expect(mockPrisma.booking.update).toHaveBeenCalledWith({
        where: { id: 51n },
        data: { status: BookingStatus.AWAITING_QUOTATION },
      });

      mockPrisma.contract.findUnique.mockResolvedValueOnce({
        id: 40n,
        bookingId: 51n,
        contractNumber: 'CT-ACC-40',
        status: ContractStatus.ACCEPTED,
        booking: { id: 51n, status: BookingStatus.AWAITING_CONTRACT, bookingType: BookingType.CUSTOM },
      });
      const cRes = await dispatchApp({
        method: 'DELETE',
        url: '/api/admin/contracts/40',
        token: adminToken,
      });
      expect(cRes.status).toBe(200);

      mockPrisma.bookingStatement.findUnique.mockResolvedValueOnce({
        id: 20n,
        bookingId: 50n,
        statementNumber: 'ST-20',
        status: StatementStatus.ISSUED,
        agreedAmount: new Prisma.Decimal('5000'),
        booking: { id: 50n, bookingNumber: 'BK-50' },
      });
      const sRes = await dispatchApp({
        method: 'DELETE',
        url: '/api/admin/statements/20',
        token: adminToken,
      });
      expect(sRes.status).toBe(200);
    });
  });

  describe('Catalogue, Bank Accounts, Deliveries & Voided Expenses Deletion', () => {
    it('unlinks bookings when deleting a Package and cascades dependent bookings when deleting a Service without deleting customers', async () => {
      mockPrisma.servicePackage.findUnique.mockResolvedValueOnce({
        id: 11n,
        serviceId: 10n,
        name: 'Gold Package',
        price: new Prisma.Decimal('4000'),
      });
      mockPrisma.booking.updateMany.mockResolvedValueOnce({ count: 2 });
      const pkgRes = await dispatchApp({
        method: 'DELETE',
        url: '/api/admin/packages/11',
        token: adminToken,
      });
      expect(pkgRes.status).toBe(200);
      expect(pkgRes.body.data.unlinkedBookingsCount).toBe(2);
      expect(mockPrisma.servicePackage.delete).toHaveBeenCalledWith({ where: { id: 11n } });

      mockPrisma.service.findUnique.mockResolvedValueOnce({
        id: 10n,
        name: 'Wedding Coverage',
        basePrice: new Prisma.Decimal('10000'),
        packages: [{ id: 101n }],
      });
      mockPrisma.booking.findMany
        .mockResolvedValueOnce([{ id: 50n }]) // dependentBookings under service
        .mockResolvedValueOnce([{ id: 50n, requestedStartTime: null }]); // deleteBookingSubtreesInTx
      mockPrisma.booking.deleteMany.mockResolvedValueOnce({ count: 1 });
      mockPrisma.servicePackage.deleteMany.mockResolvedValueOnce({ count: 1 });

      const svcRes = await dispatchApp({
        method: 'DELETE',
        url: '/api/admin/services/10',
        token: adminToken,
      });
      expect(svcRes.status).toBe(200);
      expect(mockPrisma.user.delete).not.toHaveBeenCalled();
      expect(mockPrisma.service.delete).toHaveBeenCalledWith({ where: { id: 10n } });
    });

    it('permanently deletes Studio Bank Account with payment count info, CUSTOMER_CONFIRMED deliveries, and VOIDED expenses', async () => {
      mockPrisma.studioBankAccount.findUnique.mockResolvedValueOnce({
        id: 3n,
        bankName: 'CBE',
        accountNumber: '100012345',
        accountHolder: 'Deva Studio',
      });
      mockPrisma.payment.count.mockResolvedValueOnce(5);
      const bankRes = await dispatchApp({
        method: 'DELETE',
        url: '/api/admin/bank-accounts/3',
        token: adminToken,
      });
      expect(bankRes.status).toBe(200);
      expect(bankRes.body.data.referencedPaymentsCount).toBe(5);

      mockPrisma.externalDelivery.findUnique.mockResolvedValueOnce({
        id: 80n,
        bookingId: 50n,
        channel: DeliveryChannel.TELEGRAM,
        status: ExternalDeliveryStatus.CUSTOMER_CONFIRMED,
        booking: { id: 50n, bookingNumber: 'BK-50' },
      });
      const delRes = await dispatchApp({
        method: 'DELETE',
        url: '/api/admin/deliveries/80',
        token: adminToken,
      });
      expect(delRes.status).toBe(200);

      mockPrisma.expense.findUnique.mockResolvedValueOnce({
        id: 90n,
        title: 'Voided Lens Purchase',
        category: 'Equipment',
        amount: new Prisma.Decimal('1200.00'),
        currencyCode: 'ETB',
        expenseDate: new Date('2026-12-01T00:00:00Z'),
        vendor: 'Store',
        referenceNumber: 'EXP-90',
        status: ExpenseStatus.VOIDED,
        receiptFilePath: 'expenses/voided-90.pdf',
      });
      const expRes = await dispatchApp({
        method: 'DELETE',
        url: '/api/admin/expenses/90',
        token: adminToken,
      });
      expect(expRes.status).toBe(200);
      expect(mockRemovePrivateFile).toHaveBeenCalledWith('expenses/voided-90.pdf', {
        context: 'delete-expense:90',
      });
    });
  });
});
