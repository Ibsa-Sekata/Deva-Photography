import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import supertest from 'supertest';
import { UserRole } from '@prisma/client';
import app from '../app';
import { prisma } from '../config/prisma';
import { hashPassword } from '../utils/crypto';
import { removePrivateFile } from '../utils/upload';

const request = supertest(app);

// Valid minimal magic-byte payloads
const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);
const VALID_PDF_BUFFER = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n', 'utf8');

const createdEmails: string[] = [];
const uploadedReceiptPaths: string[] = [];
let createdServiceId: bigint | null = null;
let createdBookingId: bigint | null = null;

function uniqueEmail(prefix: string): string {
  const email = `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@test.psms.local`;
  createdEmails.push(email);
  return email;
}

describe('Phase 3B — Bookings, Quotations, Contracts, Invoices & Manual Bank Payments', () => {
  let adminToken = '';
  let custAToken = '';
  let custBToken = '';
  let photoToken = '';
  let serviceId = '';

  beforeAll(async () => {
    const password = 'WorkflowTest123!';
    const passwordHash = await hashPassword(password);

    const adminEmail = uniqueEmail('p3b.admin');
    const custAEmail = uniqueEmail('p3b.custa');
    const custBEmail = uniqueEmail('p3b.custb');
    const photoEmail = uniqueEmail('p3b.photo');

    await prisma.user.create({
      data: {
        fullName: 'Phase3B Admin',
        email: adminEmail,
        passwordHash,
        role: UserRole.ADMIN,
        isActive: true,
        mustChangePassword: false,
      },
    });
    await prisma.user.create({
      data: {
        fullName: 'Customer A',
        email: custAEmail,
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
        customerProfile: { create: { address: 'Bole' } },
      },
    });
    await prisma.user.create({
      data: {
        fullName: 'Customer B',
        email: custBEmail,
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
        customerProfile: { create: { address: 'Kazanchis' } },
      },
    });
    await prisma.user.create({
      data: {
        fullName: 'Phase3B Photographer',
        email: photoEmail,
        passwordHash,
        role: UserRole.PHOTOGRAPHER,
        isActive: true,
        photographerProfile: { create: { specialization: 'Commercial' } },
      },
    });

    const svc = await prisma.service.create({
      data: {
        name: 'Commercial Shoot',
        description: 'Custom commercial shoot',
        basePrice: 10000,
        isActive: true,
      },
    });
    createdServiceId = svc.id;
    serviceId = svc.id.toString();

    const [aRes, caRes, cbRes, pRes] = await Promise.all([
      request.post('/api/auth/login').send({ email: adminEmail, password }),
      request.post('/api/auth/login').send({ email: custAEmail, password }),
      request.post('/api/auth/login').send({ email: custBEmail, password }),
      request.post('/api/auth/login').send({ email: photoEmail, password }),
    ]);

    adminToken = aRes.body.data.token;
    custAToken = caRes.body.data.token;
    custBToken = cbRes.body.data.token;
    photoToken = pRes.body.data.token;
  });

  afterAll(async () => {
    for (const rel of uploadedReceiptPaths) {
      await removePrivateFile(rel);
    }

    if (createdBookingId) {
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
      await prisma.contract.deleteMany({ where: { bookingId: createdBookingId } });
      await prisma.quotation.deleteMany({ where: { bookingId: createdBookingId } });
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

  it('executes full commercial workflow and enforces manual bank verification & isolation', async () => {
    // 1. Customer A creates CUSTOM booking -> starts PENDING_APPROVAL (not CONFIRMED)
    const bookingRes = await request
      .post('/api/bookings')
      .set('Authorization', `Bearer ${custAToken}`)
      .send({
        serviceId,
        requestedDate: '2027-01-15',
        requestedStartTime: '10:00',
        location: 'Addis Ababa Studio',
        customerRequirements: 'Product & lifestyle set',
        bookingType: 'CUSTOM',
      });
    expect(bookingRes.status).toBe(201);
    const bookingId = bookingRes.body.data.booking.id as string;
    createdBookingId = BigInt(bookingId);
    expect(bookingRes.body.data.booking.status).toBe('PENDING_APPROVAL');

    // Customer B cannot read Customer A's booking (AT-09)
    const otherCustRead = await request
      .get(`/api/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${custBToken}`);
    expect(otherCustRead.status).toBe(403);

    // 2. Admin moves booking to AWAITING_QUOTATION, prepares & sends quotation
    const decRes = await request
      .patch(`/api/admin/bookings/${bookingId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'REQUIRE_QUOTATION' });
    expect(decRes.status).toBe(200);
    expect(decRes.body.data.booking.status).toBe('AWAITING_QUOTATION');

    const quoteRes = await request
      .post(`/api/admin/bookings/${bookingId}/quotations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        items: [
          { description: 'Full-day commercial shoot', quantity: 1, unitPrice: 8000 },
          { description: 'Retouching (20 images)', quantity: 20, unitPrice: 100 },
        ],
        discountAmount: 0,
        taxAmount: 0,
        terms: '30% deposit prior to confirmation',
        sendImmediately: true,
      });
    expect(quoteRes.status).toBe(201);
    const quotationId = quoteRes.body.data.quotation.id as string;
    expect(quoteRes.body.data.quotation.totalAmount).toBe('10000');

    // Customer A accepts quotation
    const acceptQuote = await request
      .post(`/api/quotations/${quotationId}/respond`)
      .set('Authorization', `Bearer ${custAToken}`)
      .send({ decision: 'ACCEPT' });
    expect(acceptQuote.status).toBe(200);
    expect(acceptQuote.body.data.quotation.status).toBe('ACCEPTED');

    // 3. Admin creates & sends contract; Customer A accepts contract
    const contractRes = await request
      .post(`/api/admin/bookings/${bookingId}/contract`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        contractText: 'Standard commercial photography service agreement terms.',
        sendImmediately: true,
      });
    expect(contractRes.status).toBe(201);
    const contractId = contractRes.body.data.contract.id as string;

    const acceptContract = await request
      .post(`/api/contracts/${contractId}/respond`)
      .set('Authorization', `Bearer ${custAToken}`)
      .send({ decision: 'ACCEPT' });
    expect(acceptContract.status).toBe(200);
    expect(acceptContract.body.data.contract.status).toBe('ACCEPTED');

    // Cannot confirm booking before invoice/deposit is satisfied
    const prematureConfirm = await request
      .patch(`/api/admin/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ waiveDeposit: false });
    expect(prematureConfirm.status).toBe(400);

    // 4. Admin issues invoice from accepted quotation (10000 ETB)
    const invRes = await request
      .post(`/api/admin/bookings/${bookingId}/invoices`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ issueImmediately: true });
    expect(invRes.status).toBe(201);
    const invoiceId = invRes.body.data.invoice.id as string;
    expect(invRes.body.data.invoice.totalAmount).toBe('10000');
    expect(invRes.body.data.invoice.amountPaid).toBe('0');
    expect(invRes.body.data.invoice.balanceDue).toBe('10000');

    // 5. Spoofed magic-byte receipt upload is rejected
    const fakeUpload = await request
      .post(`/api/invoices/${invoiceId}/payments`)
      .set('Authorization', `Bearer ${custAToken}`)
      .field('amount', '3000')
      .field('bankName', 'CBE')
      .field('transactionReference', 'TX-FAKE-01')
      .field('transferDate', '2026-12-03')
      .attach('receipt', Buffer.from('not-really-a-jpg'), 'fake.jpg');
    expect(fakeUpload.status).toBe(400);
    expect(fakeUpload.body.code).toBe('INVALID_FILE_TYPE');

    // 6. Customer A submits 3000 ETB deposit with valid PNG receipt -> UNDER_VERIFICATION, NOT APPROVED (AT-04)
    const pay1Res = await request
      .post(`/api/invoices/${invoiceId}/payments`)
      .set('Authorization', `Bearer ${custAToken}`)
      .field('amount', '3000')
      .field('bankName', 'CBE')
      .field('transactionReference', 'TX-1001')
      .field('transferDate', '2026-12-03')
      .attach('receipt', VALID_PNG_BUFFER, 'deposit.png');
    expect(pay1Res.status).toBe(201);
    const pay1 = pay1Res.body.data.payment;
    expect(pay1.status).toBe('UNDER_VERIFICATION');
    uploadedReceiptPaths.push(pay1.receipts[0].filePath);

    // Invoice paid total MUST still be 0!
    const invCheckBeforeApproval = await request
      .get(`/api/invoices/${invoiceId}`)
      .set('Authorization', `Bearer ${custAToken}`);
    expect(invCheckBeforeApproval.status).toBe(200);
    expect(invCheckBeforeApproval.body.data.invoice.amountPaid).toBe('0');
    expect(invCheckBeforeApproval.body.data.invoice.balanceDue).toBe('10000');

    // Duplicate transaction reference blocked (AT-07)
    const dupRefRes = await request
      .post(`/api/invoices/${invoiceId}/payments`)
      .set('Authorization', `Bearer ${custAToken}`)
      .field('amount', '3000')
      .field('bankName', 'CBE')
      .field('transactionReference', 'TX-1001')
      .field('transferDate', '2026-12-03')
      .attach('receipt', VALID_PNG_BUFFER, 'dup.png');
    expect(dupRefRes.status).toBe(409);

    // Customer B and Photographer cannot view invoice or download receipt (AT-09, AT-10)
    const custBInv = await request
      .get(`/api/invoices/${invoiceId}`)
      .set('Authorization', `Bearer ${custBToken}`);
    expect(custBInv.status).toBe(403);

    const photoVerifyAttempt = await request
      .post(`/api/admin/payments/${pay1.id}/verify`)
      .set('Authorization', `Bearer ${photoToken}`)
      .send({ decision: 'APPROVED', bankChecked: true });
    expect(photoVerifyAttempt.status).toBe(403);

    const photoReceiptAttempt = await request
      .get(`/api/payments/${pay1.id}/receipts/${pay1.receipts[0].id}/download`)
      .set('Authorization', `Bearer ${photoToken}`);
    expect(photoReceiptAttempt.status).toBe(403);

    // 7. Rejection workflow: Admin rejects TX-1002 with reason -> invoice unchanged (AT-06)
    const pay2Res = await request
      .post(`/api/invoices/${invoiceId}/payments`)
      .set('Authorization', `Bearer ${custAToken}`)
      .field('amount', '2000')
      .field('bankName', 'CBE')
      .field('transactionReference', 'TX-1002')
      .field('transferDate', '2026-12-03')
      .attach('receipt', VALID_PNG_BUFFER, 'bad_slip.png');
    expect(pay2Res.status).toBe(201);
    const pay2 = pay2Res.body.data.payment;
    uploadedReceiptPaths.push(pay2.receipts[0].filePath);

    const rejectNoReason = await request
      .post(`/api/admin/payments/${pay2.id}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'REJECTED', bankChecked: true });
    expect(rejectNoReason.status).toBe(400);

    const rejectValid = await request
      .post(`/api/admin/payments/${pay2.id}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        decision: 'REJECTED',
        bankChecked: true,
        notes: 'Transfer not found on CBE statement.',
      });
    expect(rejectValid.status).toBe(200);
    expect(rejectValid.body.data.payment.status).toBe('REJECTED');
    expect(rejectValid.body.data.invoice.amountPaid).toBe('0');

    // 8. Admin cannot approve without bankChecked=true (DB-09)
    const approveNoBankCheck = await request
      .post(`/api/admin/payments/${pay1.id}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVED', bankChecked: false });
    expect(approveNoBankCheck.status).toBe(400);

    // Admin approves 3000 ETB deposit -> amountPaid=3000, balanceDue=7000 (AT-05)
    const approveDeposit = await request
      .post(`/api/admin/payments/${pay1.id}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        decision: 'APPROVED',
        bankChecked: true,
        notes: 'Confirmed on CBE statement.',
      });
    expect(approveDeposit.status).toBe(200);
    expect(approveDeposit.body.data.payment.status).toBe('APPROVED');
    expect(approveDeposit.body.data.invoice.amountPaid).toBe('3000');
    expect(approveDeposit.body.data.invoice.balanceDue).toBe('7000');
    expect(approveDeposit.body.data.invoice.status).toBe('PARTIALLY_PAID');

    // Now 30% deposit is paid -> Admin can confirm booking!
    const confirmRes = await request
      .patch(`/api/admin/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ waiveDeposit: false });
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.data.booking.status).toBe('CONFIRMED');

    // 9. Second installment (7000 ETB PDF receipt) -> PAID (AT-08)
    const pay3Res = await request
      .post(`/api/invoices/${invoiceId}/payments`)
      .set('Authorization', `Bearer ${custAToken}`)
      .field('amount', '7000')
      .field('bankName', 'Awash Bank')
      .field('transactionReference', 'TX-1003')
      .field('transferDate', '2026-12-03')
      .attach('receipt', VALID_PDF_BUFFER, 'final_transfer.pdf');
    expect(pay3Res.status).toBe(201);
    const pay3 = pay3Res.body.data.payment;
    uploadedReceiptPaths.push(pay3.receipts[0].filePath);

    const approveFinal = await request
      .post(`/api/admin/payments/${pay3.id}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVED', bankChecked: true });
    expect(approveFinal.status).toBe(200);
    expect(approveFinal.body.data.invoice.amountPaid).toBe('10000');
    expect(approveFinal.body.data.invoice.balanceDue).toBe('0');
    expect(approveFinal.body.data.invoice.status).toBe('PAID');

    // Customer A can download own receipt securely
    const dlReceipt = await request
      .get(`/api/payments/${pay1.id}/receipts/${pay1.receipts[0].id}/download`)
      .set('Authorization', `Bearer ${custAToken}`);
    expect(dlReceipt.status).toBe(200);
  });
});
