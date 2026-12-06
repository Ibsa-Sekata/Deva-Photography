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
const uploadedReceiptPaths: string[] = [];
const createdBookingIds: bigint[] = [];
let createdServiceId: bigint | null = null;
let createdPackageId: bigint | null = null;

function uniqueEmail(prefix: string): string {
  const email = `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@test.psms.local`;
  createdEmails.push(email);
  return email;
}

describe('Booking Approval -> Invoice Generation -> Customer Payment Workflow', () => {
  let adminToken = '';
  let custAToken = '';
  let custBToken = '';
  let serviceId = '';
  let packageId = '';

  beforeAll(async () => {
    const password = 'InvoiceFlow123!';
    const passwordHash = await hashPassword(password);

    const adminEmail = uniqueEmail('invflow.admin');
    const custAEmail = uniqueEmail('invflow.custa');
    const custBEmail = uniqueEmail('invflow.custb');

    await prisma.user.create({
      data: {
        fullName: 'Invoice Flow Admin',
        email: adminEmail,
        passwordHash,
        role: UserRole.ADMIN,
        isActive: true,
        mustChangePassword: false,
      },
    });
    await prisma.user.create({
      data: {
        fullName: 'Invoice Flow Customer A',
        email: custAEmail,
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
        customerProfile: { create: { address: 'Addis Ababa' } },
      },
    });
    await prisma.user.create({
      data: {
        fullName: 'Invoice Flow Customer B',
        email: custBEmail,
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
        customerProfile: { create: { address: 'Bole' } },
      },
    });

    const service = await prisma.service.create({
      data: {
        name: `Wedding Flow Service ${Date.now()}`,
        basePrice: 15000,
        durationMinutes: 240,
        isActive: true,
      },
    });
    createdServiceId = service.id;
    serviceId = service.id.toString();

    const pkg = await prisma.servicePackage.create({
      data: {
        serviceId: service.id,
        name: `Gold Wedding Package ${Date.now()}`,
        price: 12000,
        includedPhotos: 100,
        durationMinutes: 240,
        isActive: true,
      },
    });
    createdPackageId = pkg.id;
    packageId = pkg.id.toString();

    const [aLogin, caLogin, cbLogin] = await Promise.all([
      request.post('/api/auth/login').send({ email: adminEmail, password }),
      request.post('/api/auth/login').send({ email: custAEmail, password }),
      request.post('/api/auth/login').send({ email: custBEmail, password }),
    ]);

    adminToken = aLogin.body.data.token;
    custAToken = caLogin.body.data.token;
    custBToken = cbLogin.body.data.token;
  });

  afterAll(async () => {
    for (const rel of uploadedReceiptPaths) {
      await removePrivateFile(rel);
    }

    if (createdBookingIds.length > 0) {
      const invoices = await prisma.invoice.findMany({
        where: { bookingId: { in: createdBookingIds } },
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
          await prisma.paymentVerificationEvent.deleteMany({
            where: { paymentId: { in: paymentIds } },
          });
          await prisma.paymentReceipt.deleteMany({
            where: { paymentId: { in: paymentIds } },
          });
          await prisma.payment.deleteMany({ where: { id: { in: paymentIds } } });
        }
        await prisma.invoice.deleteMany({ where: { id: { in: invoiceIds } } });
      }
      await prisma.contract.deleteMany({ where: { bookingId: { in: createdBookingIds } } });
      await prisma.quotation.deleteMany({ where: { bookingId: { in: createdBookingIds } } });
      await prisma.booking.deleteMany({ where: { id: { in: createdBookingIds } } });
    }

    if (createdPackageId) {
      await prisma.servicePackage.deleteMany({ where: { id: createdPackageId } });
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
        await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.customerProfile.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    }

    await prisma.$disconnect();
  });

  it('auto-generates a single invoice on standard booking approval, enforces isolation, and calculates multi-installment balances', async () => {
    // 1. Customer A creates a STANDARD booking
    const createRes = await request
      .post('/api/bookings')
      .set('Authorization', `Bearer ${custAToken}`)
      .send({
        serviceId,
        packageId,
        requestedDate: '2027-07-20',
        bookingType: 'STANDARD',
        submitImmediately: true,
      });
    expect(createRes.status).toBe(201);
    const bookingId = createRes.body.data.booking.id as string;
    createdBookingIds.push(BigInt(bookingId));

    // 2. Admin approves STANDARD booking -> invoice generated automatically, booking stays APPROVED (NOT CONFIRMED)
    const approveRes = await request
      .patch(`/api/admin/bookings/${bookingId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.booking.status).toBe('APPROVED');
    expect(approveRes.body.data.booking.invoices).toHaveLength(1);
    const generatedInv = approveRes.body.data.booking.invoices[0];
    expect(generatedInv.status).toBe('ISSUED');
    expect(generatedInv.totalAmount).toBe('12000');
    expect(generatedInv.amountPaid).toBe('0');
    expect(generatedInv.balanceDue).toBe('12000');

    // 3. Repeated approval does NOT create duplicate invoices
    const repeatApprove = await request
      .patch(`/api/admin/bookings/${bookingId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE' });
    expect(repeatApprove.status).toBe(200);
    expect(repeatApprove.body.data.booking.invoices).toHaveLength(1);

    const dbInvoiceCount = await prisma.invoice.count({
      where: { bookingId: BigInt(bookingId) },
    });
    expect(dbInvoiceCount).toBe(1);

    // 4. Invoice appears in Customer A portal with booking, service/package, and deposit info
    const custAList = await request
      .get('/api/invoices')
      .set('Authorization', `Bearer ${custAToken}`);
    expect(custAList.status).toBe(200);
    const foundInv = custAList.body.data.items.find(
      (i: { id: string }) => i.id === generatedInv.id
    );
    expect(foundInv).toBeDefined();
    expect(foundInv.booking.bookingNumber).toBe(createRes.body.data.booking.bookingNumber);
    expect(foundInv.booking.service.name).toContain('Wedding Flow Service');
    expect(foundInv.booking.package.name).toContain('Gold Wedding Package');
    expect(foundInv.requiredDepositAmount).toBeDefined();

    // 5. Customer B cannot view Customer A's invoice
    const custBList = await request
      .get('/api/invoices')
      .set('Authorization', `Bearer ${custBToken}`);
    expect(custBList.status).toBe(200);
    expect(
      custBList.body.data.items.some((i: { id: string }) => i.id === generatedInv.id)
    ).toBe(false);

    const custBGet = await request
      .get(`/api/invoices/${generatedInv.id}`)
      .set('Authorization', `Bearer ${custBToken}`);
    expect(custBGet.status).toBe(403);

    // 6. Customer A uploads receipt -> stays UNDER_VERIFICATION with 0 paid
    const pay1Res = await request
      .post(`/api/invoices/${generatedInv.id}/payments`)
      .set('Authorization', `Bearer ${custAToken}`)
      .field('amount', '4000')
      .field('bankName', 'Commercial Bank of Ethiopia')
      .field('transactionReference', `INVF-TX1-${Date.now()}`)
      .field('transferDate', '2026-12-06')
      .attach('receipt', VALID_PNG_BUFFER, 'deposit1.png');
    expect(pay1Res.status).toBe(201);
    const pay1 = pay1Res.body.data.payment;
    expect(pay1.status).toBe('UNDER_VERIFICATION');
    uploadedReceiptPaths.push(pay1.receipts[0].filePath);

    const beforeVerifyInv = await request
      .get(`/api/invoices/${generatedInv.id}`)
      .set('Authorization', `Bearer ${custAToken}`);
    expect(beforeVerifyInv.body.data.invoice.amountPaid).toBe('0');
    expect(beforeVerifyInv.body.data.invoice.balanceDue).toBe('12000');

    // 7. Admin rejects a fake/invalid submission -> paid amount unchanged
    const badPayRes = await request
      .post(`/api/invoices/${generatedInv.id}/payments`)
      .set('Authorization', `Bearer ${custAToken}`)
      .field('amount', '2000')
      .field('bankName', 'Oromia Bank')
      .field('transactionReference', `INVF-TXBAD-${Date.now()}`)
      .field('transferDate', '2026-12-06')
      .attach('receipt', VALID_PNG_BUFFER, 'bad_deposit.png');
    expect(badPayRes.status).toBe(201);
    const badPay = badPayRes.body.data.payment;
    uploadedReceiptPaths.push(badPay.receipts[0].filePath);

    const rejectRes = await request
      .post(`/api/admin/payments/${badPay.id}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        decision: 'REJECTED',
        bankChecked: true,
        notes: 'Transaction not found on bank statement.',
      });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.invoice.amountPaid).toBe('0');
    expect(rejectRes.body.data.invoice.balanceDue).toBe('12000');

    // 8. Admin approves first installment (4000) -> amountPaid=4000, balanceDue=8000, PARTIALLY_PAID
    const approve1 = await request
      .post(`/api/admin/payments/${pay1.id}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVED', bankChecked: true });
    expect(approve1.status).toBe(200);
    expect(approve1.body.data.invoice.amountPaid).toBe('4000');
    expect(approve1.body.data.invoice.balanceDue).toBe('8000');
    expect(approve1.body.data.invoice.status).toBe('PARTIALLY_PAID');

    // 9. Second installment (8000) approved -> amountPaid=12000, balanceDue=0, PAID
    const pay2Res = await request
      .post(`/api/invoices/${generatedInv.id}/payments`)
      .set('Authorization', `Bearer ${custAToken}`)
      .field('amount', '8000')
      .field('bankName', 'Commercial Bank of Ethiopia')
      .field('transactionReference', `INVF-TX2-${Date.now()}`)
      .field('transferDate', '2026-12-06')
      .attach('receipt', VALID_PDF_BUFFER, 'final2.pdf');
    expect(pay2Res.status).toBe(201);
    const pay2 = pay2Res.body.data.payment;
    uploadedReceiptPaths.push(pay2.receipts[0].filePath);

    const approve2 = await request
      .post(`/api/admin/payments/${pay2.id}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVED', bankChecked: true });
    expect(approve2.status).toBe(200);
    expect(approve2.body.data.invoice.amountPaid).toBe('12000');
    expect(approve2.body.data.invoice.balanceDue).toBe('0');
    expect(approve2.body.data.invoice.status).toBe('PAID');
  });

  it('does not generate standard-price invoices for CUSTOM bookings until quotation is accepted', async () => {
    const customBkRes = await request
      .post('/api/bookings')
      .set('Authorization', `Bearer ${custAToken}`)
      .send({
        serviceId,
        requestedDate: '2027-08-10',
        bookingType: 'CUSTOM',
        customerRequirements: 'Two-day destination coverage',
        submitImmediately: true,
      });
    expect(customBkRes.status).toBe(201);
    const customBookingId = customBkRes.body.data.booking.id as string;
    createdBookingIds.push(BigInt(customBookingId));

    // Even if Admin sends APPROVE on a CUSTOM booking, no standard-price invoice may be generated
    const approveCustomRes = await request
      .patch(`/api/admin/bookings/${customBookingId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE' });
    expect(approveCustomRes.status).toBe(200);
    expect(approveCustomRes.body.data.booking.invoices).toHaveLength(0);

    // Admin prepares & sends custom quotation for 22500 ETB
    const quoteRes = await request
      .post(`/api/admin/bookings/${customBookingId}/quotations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        items: [{ description: 'Custom 2-day destination shoot', quantity: 1, unitPrice: 22500 }],
        discountAmount: 0,
        taxAmount: 0,
        sendImmediately: true,
      });
    expect(quoteRes.status).toBe(201);
    const quotationId = quoteRes.body.data.quotation.id as string;

    // Customer accepts quotation -> custom-priced invoice generated automatically
    const acceptQuoteRes = await request
      .post(`/api/quotations/${quotationId}/respond`)
      .set('Authorization', `Bearer ${custAToken}`)
      .send({ decision: 'ACCEPT' });
    expect(acceptQuoteRes.status).toBe(200);
    expect(acceptQuoteRes.body.data.quotation.status).toBe('ACCEPTED');

    const custInvoices = await request
      .get('/api/invoices')
      .set('Authorization', `Bearer ${custAToken}`);
    expect(custInvoices.status).toBe(200);
    const customInv = custInvoices.body.data.items.find(
      (i: { bookingId: string }) => i.bookingId === customBookingId
    );
    expect(customInv).toBeDefined();
    expect(customInv.totalAmount).toBe('22500');
    expect(customInv.status).toBe('ISSUED');
  });
});
