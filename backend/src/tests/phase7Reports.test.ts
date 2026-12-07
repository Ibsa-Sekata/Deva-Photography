import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import supertest from 'supertest';
import {
  AssetType,
  AssignmentStatus,
  BookingStatus,
  BookingType,
  ExpenseStatus,
  GalleryStatus,
  InvoiceStatus,
  JobStatus,
  PaymentMethod,
  PaymentStatus,
  RevisionStatus,
  UserRole,
} from '@prisma/client';
import app from '../app';
import { prisma } from '../config/prisma';
import { hashPassword } from '../utils/crypto';
import { generateReferenceCode } from '../utils/refCode';

const request = supertest(app);

const createdEmails: string[] = [];
let createdServiceId: bigint | null = null;
let createdPackageId: bigint | null = null;
const createdBookingIds: bigint[] = [];
const createdInvoiceIds: bigint[] = [];
const createdPaymentIds: bigint[] = [];
const createdExpenseIds: bigint[] = [];
const createdJobIds: bigint[] = [];
const createdFeedbackIds: bigint[] = [];
const createdPhotoIds: bigint[] = [];
const createdRevisionIds: bigint[] = [];

function uniqueEmail(prefix: string): string {
  const email = `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@test.psms.local`;
  createdEmails.push(email);
  return email;
}

describe('Phase 7 — Admin Reports & Analytics', () => {
  let adminToken = '';
  let custToken = '';
  let photoToken = '';
  let photoProfileId = 0n;

  beforeAll(async () => {
    const password = 'ReportTest123!';
    const passwordHash = await hashPassword(password);

    const adminEmail = uniqueEmail('p7.admin');
    const custEmail = uniqueEmail('p7.cust');
    const photoEmail = uniqueEmail('p7.photo');

    const admin = await prisma.user.create({
      data: {
        fullName: 'Phase 7 Admin',
        email: adminEmail,
        passwordHash,
        role: UserRole.ADMIN,
        isActive: true,
        mustChangePassword: false,
      },
    });

    const cust = await prisma.user.create({
      data: {
        fullName: 'Phase 7 Customer',
        email: custEmail,
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
        createdAt: new Date('2025-05-02T10:00:00.000Z'),
        customerProfile: {
          create: { createdAt: new Date('2025-05-02T10:00:00.000Z') },
        },
      },
      include: { customerProfile: true },
    });

    const photo = await prisma.user.create({
      data: {
        fullName: 'Phase 7 Photographer',
        email: photoEmail,
        passwordHash,
        role: UserRole.PHOTOGRAPHER,
        isActive: true,
        photographerProfile: { create: { specialization: 'Editorial' } },
      },
      include: { photographerProfile: true },
    });
    photoProfileId = photo.photographerProfile!.id;

    const service = await prisma.service.create({
      data: {
        name: `Phase7 Service ${Date.now()}`,
        basePrice: 5000,
        durationMinutes: 90,
        isActive: true,
      },
    });
    createdServiceId = service.id;

    const pkg = await prisma.servicePackage.create({
      data: {
        serviceId: service.id,
        name: `Phase7 Package ${Date.now()}`,
        price: 5000,
        includedPhotos: 20,
        durationMinutes: 90,
        isActive: true,
      },
    });
    createdPackageId = pkg.id;

    const custId = cust.customerProfile!.id;

    // 4 Bookings inside May 2025: 2 COMPLETED (1 STANDARD, 1 CUSTOM), 1 REJECTED (CUSTOM), 1 CANCELLED (STANDARD)
    const b1 = await prisma.booking.create({
      data: {
        bookingNumber: generateReferenceCode('BK'),
        customerId: custId,
        serviceId: service.id,
        packageId: pkg.id,
        requestedDate: new Date('2025-05-10T00:00:00.000Z'),
        bookingType: BookingType.STANDARD,
        status: BookingStatus.COMPLETED,
        createdAt: new Date('2025-05-03T10:00:00.000Z'),
      },
    });
    const b2 = await prisma.booking.create({
      data: {
        bookingNumber: generateReferenceCode('BK'),
        customerId: custId,
        serviceId: service.id,
        requestedDate: new Date('2025-05-14T00:00:00.000Z'),
        bookingType: BookingType.CUSTOM,
        status: BookingStatus.COMPLETED,
        createdAt: new Date('2025-05-04T10:00:00.000Z'),
      },
    });
    const b3 = await prisma.booking.create({
      data: {
        bookingNumber: generateReferenceCode('BK'),
        customerId: custId,
        serviceId: service.id,
        requestedDate: new Date('2025-05-18T00:00:00.000Z'),
        bookingType: BookingType.CUSTOM,
        status: BookingStatus.REJECTED,
        createdAt: new Date('2025-05-05T10:00:00.000Z'),
      },
    });
    const b4 = await prisma.booking.create({
      data: {
        bookingNumber: generateReferenceCode('BK'),
        customerId: custId,
        serviceId: service.id,
        packageId: pkg.id,
        requestedDate: new Date('2025-05-22T00:00:00.000Z'),
        bookingType: BookingType.STANDARD,
        status: BookingStatus.CANCELLED,
        createdAt: new Date('2025-05-06T10:00:00.000Z'),
      },
    });
    createdBookingIds.push(b1.id, b2.id, b3.id, b4.id);

    // Invoices inside May 2025
    const inv1 = await prisma.invoice.create({
      data: {
        bookingId: b1.id,
        invoiceNumber: generateReferenceCode('INV'),
        subtotal: 10000,
        discountAmount: 0,
        taxAmount: 0,
        totalAmount: 10000,
        amountPaid: 10000,
        balanceDue: 0,
        currencyCode: 'ETB',
        status: InvoiceStatus.PAID,
        issuedBy: admin.id,
        createdAt: new Date('2025-05-08T10:00:00.000Z'),
      },
    });
    const inv2 = await prisma.invoice.create({
      data: {
        bookingId: b2.id,
        invoiceNumber: generateReferenceCode('INV'),
        subtotal: 5000,
        discountAmount: 0,
        taxAmount: 0,
        totalAmount: 5000,
        amountPaid: 2000,
        balanceDue: 3000,
        currencyCode: 'ETB',
        status: InvoiceStatus.PARTIALLY_PAID,
        issuedBy: admin.id,
        createdAt: new Date('2025-05-09T10:00:00.000Z'),
      },
    });
    createdInvoiceIds.push(inv1.id, inv2.id);

    // Payments: 3 APPROVED in May 2025 (12000 total), 1 UNDER_VERIFICATION (1500), 1 REJECTED (1000), 1 APPROVED outside range (Apr 30)
    const p1 = await prisma.payment.create({
      data: {
        invoiceId: inv1.id,
        customerId: custId,
        amount: 4000,
        currencyCode: 'ETB',
        paymentMethod: PaymentMethod.BANK_TRANSFER,
        bankName: 'CBE',
        transactionReference: `P7-TX-${Date.now()}-1`,
        transferDate: new Date('2025-05-10T00:00:00.000Z'),
        status: PaymentStatus.APPROVED,
        verifiedBy: admin.id,
        verifiedAt: new Date('2025-05-10T12:00:00.000Z'),
        createdAt: new Date('2025-05-10T09:00:00.000Z'),
      },
    });
    const p2 = await prisma.payment.create({
      data: {
        invoiceId: inv1.id,
        customerId: custId,
        amount: 6000,
        currencyCode: 'ETB',
        paymentMethod: PaymentMethod.BANK_TRANSFER,
        bankName: 'CBE',
        transactionReference: `P7-TX-${Date.now()}-2`,
        transferDate: new Date('2025-05-12T00:00:00.000Z'),
        status: PaymentStatus.APPROVED,
        verifiedBy: admin.id,
        verifiedAt: new Date('2025-05-12T12:00:00.000Z'),
        createdAt: new Date('2025-05-12T09:00:00.000Z'),
      },
    });
    const p3 = await prisma.payment.create({
      data: {
        invoiceId: inv2.id,
        customerId: custId,
        amount: 2000,
        currencyCode: 'ETB',
        paymentMethod: PaymentMethod.BANK_TRANSFER,
        bankName: 'Awash',
        transactionReference: `P7-TX-${Date.now()}-3`,
        transferDate: new Date('2025-05-15T00:00:00.000Z'),
        status: PaymentStatus.APPROVED,
        verifiedBy: admin.id,
        verifiedAt: new Date('2025-05-15T12:00:00.000Z'),
        createdAt: new Date('2025-05-15T09:00:00.000Z'),
      },
    });
    const p4Unverified = await prisma.payment.create({
      data: {
        invoiceId: inv2.id,
        customerId: custId,
        amount: 1500,
        currencyCode: 'ETB',
        paymentMethod: PaymentMethod.BANK_TRANSFER,
        bankName: 'Awash',
        transactionReference: `P7-TX-${Date.now()}-4`,
        transferDate: new Date('2025-05-16T00:00:00.000Z'),
        status: PaymentStatus.UNDER_VERIFICATION,
        createdAt: new Date('2025-05-16T09:00:00.000Z'),
      },
    });
    const p5Rejected = await prisma.payment.create({
      data: {
        invoiceId: inv2.id,
        customerId: custId,
        amount: 1000,
        currencyCode: 'ETB',
        paymentMethod: PaymentMethod.BANK_TRANSFER,
        bankName: 'Awash',
        transactionReference: `P7-TX-${Date.now()}-5`,
        transferDate: new Date('2025-05-17T00:00:00.000Z'),
        status: PaymentStatus.REJECTED,
        verifiedBy: admin.id,
        verifiedAt: new Date('2025-05-17T12:00:00.000Z'),
        rejectionReason: 'Mismatch',
        createdAt: new Date('2025-05-17T09:00:00.000Z'),
      },
    });
    const p6OutsideRange = await prisma.payment.create({
      data: {
        invoiceId: inv1.id,
        customerId: custId,
        amount: 9999,
        currencyCode: 'ETB',
        paymentMethod: PaymentMethod.BANK_TRANSFER,
        bankName: 'CBE',
        transactionReference: `P7-TX-${Date.now()}-6`,
        transferDate: new Date('2025-04-30T00:00:00.000Z'),
        status: PaymentStatus.APPROVED,
        verifiedBy: admin.id,
        verifiedAt: new Date('2025-04-30T12:00:00.000Z'),
        createdAt: new Date('2025-04-30T09:00:00.000Z'),
      },
    });
    createdPaymentIds.push(
      p1.id,
      p2.id,
      p3.id,
      p4Unverified.id,
      p5Rejected.id,
      p6OutsideRange.id
    );

    // Expenses inside May 2025: 2 ACTIVE (1500 + 500.50 = 2000.50), 1 VOIDED (8000)
    const e1 = await prisma.expense.create({
      data: {
        title: 'May Memory Cards',
        category: 'Photography materials',
        amount: 1500,
        currencyCode: 'ETB',
        expenseDate: new Date('2025-05-05T00:00:00.000Z'),
        paymentMethod: 'CASH',
        status: ExpenseStatus.ACTIVE,
        recordedBy: admin.id,
      },
    });
    const e2 = await prisma.expense.create({
      data: {
        title: 'May Utility Bill',
        category: 'Electricity and utilities',
        amount: 500.5,
        currencyCode: 'ETB',
        expenseDate: new Date('2025-05-20T00:00:00.000Z'),
        paymentMethod: 'BANK_TRANSFER',
        status: ExpenseStatus.ACTIVE,
        recordedBy: admin.id,
      },
    });
    const e3Voided = await prisma.expense.create({
      data: {
        title: 'Voided Lens Purchase',
        category: 'Equipment purchases',
        amount: 8000,
        currencyCode: 'ETB',
        expenseDate: new Date('2025-05-21T00:00:00.000Z'),
        paymentMethod: 'CASH',
        status: ExpenseStatus.VOIDED,
        voidReason: 'Cancelled order',
        voidedBy: admin.id,
        voidedAt: new Date('2025-05-22T00:00:00.000Z'),
        recordedBy: admin.id,
      },
    });
    createdExpenseIds.push(e1.id, e2.id, e3Voided.id);

    // Jobs in May 2025 for Photographer: 1 COMPLETED, 1 REVISION with RevisionRequest
    const j1 = await prisma.photographyJob.create({
      data: {
        bookingId: b1.id,
        jobNumber: generateReferenceCode('JOB'),
        status: JobStatus.COMPLETED,
        createdBy: admin.id,
        createdAt: new Date('2025-05-10T10:00:00.000Z'),
        assignments: {
          create: {
            photographerId: photoProfileId,
            assignedBy: admin.id,
            assignmentStatus: AssignmentStatus.COMPLETED,
          },
        },
      },
    });
    const j2 = await prisma.photographyJob.create({
      data: {
        bookingId: b2.id,
        jobNumber: generateReferenceCode('JOB'),
        status: JobStatus.REVISION,
        createdBy: admin.id,
        createdAt: new Date('2025-05-14T10:00:00.000Z'),
        assignments: {
          create: {
            photographerId: photoProfileId,
            assignedBy: admin.id,
            assignmentStatus: AssignmentStatus.ACCEPTED,
          },
        },
        gallery: {
          create: {
            customerId: custId,
            title: 'May Gallery',
            status: GalleryStatus.READY,
          },
        },
      },
      include: { gallery: true },
    });
    createdJobIds.push(j1.id, j2.id);

    const photoAsset = await prisma.photoAsset.create({
      data: {
        jobId: j2.id,
        galleryId: j2.gallery!.id,
        uploadedBy: photo.id,
        assetType: AssetType.PREVIEW,
        filePath: 'jobs/test/p7_preview.png',
        originalFilename: 'p7_preview.png',
        mimeType: 'image/png',
        fileSizeBytes: 100n,
        isPublished: true,
      },
    });
    createdPhotoIds.push(photoAsset.id);

    const rev = await prisma.revisionRequest.create({
      data: {
        photoAssetId: photoAsset.id,
        customerId: custId,
        roundNumber: 1,
        description: 'Brighten shadows',
        status: RevisionStatus.OPEN,
      },
    });
    createdRevisionIds.push(rev.id);

    // Feedback in May 2025: 5 visible, 3 visible, 1 hidden -> visible avg = 4.0
    const fb1 = await prisma.feedback.create({
      data: {
        bookingId: b1.id,
        customerId: custId,
        rating: 5,
        comment: 'Amazing results!',
        isHidden: false,
        createdAt: new Date('2025-05-25T10:00:00.000Z'),
      },
    });
    const fb2 = await prisma.feedback.create({
      data: {
        bookingId: b2.id,
        customerId: custId,
        rating: 3,
        comment: 'Good overall session.',
        isHidden: false,
        createdAt: new Date('2025-05-26T10:00:00.000Z'),
      },
    });
    const fb3Hidden = await prisma.feedback.create({
      data: {
        bookingId: b3.id,
        customerId: custId,
        rating: 1,
        comment: 'Spam test comment',
        isHidden: true,
        moderationReason: 'Hidden spam',
        moderatedBy: admin.id,
        moderatedAt: new Date('2025-05-27T10:00:00.000Z'),
        createdAt: new Date('2025-05-27T09:00:00.000Z'),
      },
    });
    createdFeedbackIds.push(fb1.id, fb2.id, fb3Hidden.id);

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
    if (createdRevisionIds.length > 0) {
      await prisma.revisionRequest.deleteMany({ where: { id: { in: createdRevisionIds } } });
    }
    if (createdPhotoIds.length > 0) {
      await prisma.photoVersion.deleteMany({ where: { photoAssetId: { in: createdPhotoIds } } });
      await prisma.photoAsset.deleteMany({ where: { id: { in: createdPhotoIds } } });
    }
    if (createdJobIds.length > 0) {
      await prisma.gallery.deleteMany({ where: { jobId: { in: createdJobIds } } });
      await prisma.jobAssignment.deleteMany({ where: { jobId: { in: createdJobIds } } });
      await prisma.photographyJob.deleteMany({ where: { id: { in: createdJobIds } } });
    }
    if (createdPaymentIds.length > 0) {
      await prisma.payment.deleteMany({ where: { id: { in: createdPaymentIds } } });
    }
    if (createdInvoiceIds.length > 0) {
      await prisma.invoice.deleteMany({ where: { id: { in: createdInvoiceIds } } });
    }
    if (createdFeedbackIds.length > 0) {
      await prisma.feedback.deleteMany({ where: { id: { in: createdFeedbackIds } } });
    }
    if (createdBookingIds.length > 0) {
      await prisma.booking.deleteMany({ where: { id: { in: createdBookingIds } } });
    }
    if (createdPackageId) {
      await prisma.servicePackage.deleteMany({ where: { id: createdPackageId } });
    }
    if (createdServiceId) {
      await prisma.service.deleteMany({ where: { id: createdServiceId } });
    }
    if (createdExpenseIds.length > 0) {
      await prisma.expense.deleteMany({ where: { id: { in: createdExpenseIds } } });
    }

    const users = await prisma.user.findMany({
      where: { email: { in: createdEmails } },
      select: { id: true },
    });
    const userIds = users.map((u) => u.id);
    if (userIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.customerProfile.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.photographerProfile.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }

    await prisma.$disconnect();
  });

  it('blocks non-ADMIN roles from all report & export endpoints and validates date filters', async () => {
    const endpoints = [
      '/api/admin/reports/overview',
      '/api/admin/reports/financial',
      '/api/admin/reports/bookings',
      '/api/admin/reports/expenses',
      '/api/admin/reports/photographers',
      '/api/admin/reports/customers',
      '/api/admin/reports/export/csv?section=financial',
      '/api/admin/reports/export/pdf',
    ];

    for (const url of endpoints) {
      const unauth = await request.get(url);
      const custRes = await request.get(url).set('Authorization', `Bearer ${custToken}`);
      const photoRes = await request.get(url).set('Authorization', `Bearer ${photoToken}`);
      expect(unauth.status).toBe(401);
      expect(custRes.status).toBe(403);
      expect(photoRes.status).toBe(403);
    }

    const badCustom = await request
      .get('/api/admin/reports/financial?preset=custom')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(badCustom.status).toBe(400);

    const invertedRange = await request
      .get(
        '/api/admin/reports/financial?preset=custom&fromDate=2025-05-31&toDate=2025-05-01'
      )
      .set('Authorization', `Bearer ${adminToken}`);
    expect(invertedRange.status).toBe(400);
  });

  it('computes accurate financial, booking, expense, photographer, and customer/feedback metrics and exports CSV/PDF', async () => {
    const rangeQs = 'preset=custom&fromDate=2025-05-01&toDate=2025-05-31';

    // 1. Financial accuracy: approved-only revenue, VOIDED expenses excluded, date boundary respected
    const finRes = await request
      .get(`/api/admin/reports/financial?${rangeQs}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(finRes.status).toBe(200);
    const fin = finRes.body.data;
    expect(fin.currencyCode).toBe('ETB');
    expect(fin.summary.totalApprovedPayments).toBe('12000.00');
    expect(fin.summary.approvedPaymentsCount).toBe(3);
    expect(fin.summary.totalActiveExpenses).toBe('2000.50');
    expect(fin.summary.activeExpensesCount).toBe(2);
    expect(fin.summary.netCashFlow).toBe('9999.50');
    expect(fin.summary.totalInvoicedAmount).toBe('15000.00');
    expect(fin.summary.outstandingBalance).toBe('3000.00');
    expect(fin.summary.fullyPaidInvoicesCount).toBe(1);
    expect(fin.summary.partiallyPaidInvoicesCount).toBe(1);
    expect(fin.summary.partialPaymentsCount).toBe(3);
    expect(fin.summary.unverifiedPendingCount).toBe(1);
    expect(fin.summary.unverifiedPendingAmount).toBe('1500.00');

    // 2. Booking calculations
    const bkRes = await request
      .get(`/api/admin/reports/bookings?${rangeQs}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(bkRes.status).toBe(200);
    const bk = bkRes.body.data;
    expect(bk.summary.totalBookings).toBe(4);
    expect(bk.summary.standardCount).toBe(2);
    expect(bk.summary.customCount).toBe(2);
    expect(bk.summary.completedCount).toBe(2);
    expect(bk.summary.rejectedCount).toBe(1);
    expect(bk.summary.cancelledCount).toBe(1);

    // 3. Expense report calculations
    const expRes = await request
      .get(`/api/admin/reports/expenses?${rangeQs}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(expRes.status).toBe(200);
    expect(expRes.body.data.summary.totalActiveAmount).toBe('2000.50');
    expect(expRes.body.data.summary.voidedCount).toBe(1);
    expect(expRes.body.data.byCategory.length).toBe(2);

    // 4. Photographer performance calculations (no financial leakage)
    const phRes = await request
      .get(`/api/admin/reports/photographers?${rangeQs}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(phRes.status).toBe(200);
    const phRow = phRes.body.data.photographers.find(
      (p: any) => p.photographerProfileId === photoProfileId.toString()
    );
    expect(phRow).toBeDefined();
    expect(phRow.assignedJobs).toBe(2);
    expect(phRow.completedJobs).toBe(1);
    expect(phRow.activeJobs).toBe(1);
    expect(phRow.jobsRequiringRevisions).toBe(1);
    expect(phRow.completionRate).toBe(50);

    // 5. Customer & Feedback aggregates (hidden feedback excluded)
    const custRes = await request
      .get(`/api/admin/reports/customers?${rangeQs}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(custRes.status).toBe(200);
    const custData = custRes.body.data;
    expect(custData.summary.newCustomersInRange).toBe(1);
    expect(custData.summary.customersWithCompletedBookings).toBe(1);
    expect(custData.summary.repeatCustomers).toBe(1);
    expect(custData.feedback.averageRating).toBe(4);
    expect(custData.feedback.visibleCount).toBe(2);
    expect(custData.feedback.hiddenCount).toBe(1);

    // 6. CSV & PDF exports respect filters
    const csvFin = await request
      .get(`/api/admin/reports/export/csv?section=financial&${rangeQs}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csvFin.status).toBe(200);
    expect(csvFin.headers['content-type']).toContain('text/csv');
    expect(csvFin.text).toContain('12000.00');
    expect(csvFin.text).toContain('2000.50');
    expect(csvFin.text).toContain('9999.50');

    const csvExp = await request
      .get(`/api/admin/reports/export/csv?section=expenses&${rangeQs}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csvExp.status).toBe(200);
    expect(csvExp.text).toContain('May Memory Cards');

    const csvBk = await request
      .get(`/api/admin/reports/export/csv?section=bookings&${rangeQs}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csvBk.status).toBe(200);
    expect(csvBk.text).toContain('Booking Number');

    const csvPh = await request
      .get(`/api/admin/reports/export/csv?section=photographers&${rangeQs}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(csvPh.status).toBe(200);
    expect(csvPh.text).toContain('Phase 7 Photographer');

    const pdfRes = await request
      .get(`/api/admin/reports/export/pdf?${rangeQs}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    const pdfBuf = pdfRes.body as Buffer;
    expect(pdfBuf.subarray(0, 8).toString('utf8')).toBe('%PDF-1.4');
    expect(pdfBuf.toString('utf8')).toContain('12000.00');
    expect(pdfBuf.toString('utf8')).toContain('%%EOF');
  });
});
