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
    const tgHandle = `invflow_${Date.now().toString(36)}`;
    await prisma.user.create({
      data: {
        fullName: 'Invoice Flow Customer A',
        email: custAEmail,
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
        customerProfile: { create: { address: 'Addis Ababa', telegramUsername: tgHandle } },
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
        basePrice: 12000,
        durationMinutes: 240,
        isActive: true,
      },
    });
    createdServiceId = service.id;
    serviceId = service.id.toString();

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
      await prisma.externalDelivery.deleteMany({ where: { bookingId: { in: createdBookingIds } } });
      await prisma.bookingStatement.deleteMany({ where: { bookingId: { in: createdBookingIds } } });
      await prisma.contract.deleteMany({ where: { bookingId: { in: createdBookingIds } } });
      await prisma.quotation.deleteMany({ where: { bookingId: { in: createdBookingIds } } });
      await prisma.booking.deleteMany({ where: { id: { in: createdBookingIds } } });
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

  it('executes complete booking -> approval -> post-session set final price -> manual invoice -> payment verification -> Telegram mark delivered workflow', async () => {
    // 1. Customer A creates a booking without quantity or price -> 0 invoices
    const createRes = await request
      .post('/api/bookings')
      .set('Authorization', `Bearer ${custAToken}`)
      .send({
        serviceId,
        requestedDate: '2027-07-20',
        bookingType: 'STANDARD',
        submitImmediately: true,
      });
    expect(createRes.status).toBe(201);
    const bookingId = createRes.body.data.booking.id as string;
    createdBookingIds.push(BigInt(bookingId));
    expect(createRes.body.data.booking.invoices).toHaveLength(0);

    // 2. Admin approves booking -> stays APPROVED with 0 invoices (no automatic invoice on approval)
    const approveRes = await request
      .patch(`/api/admin/bookings/${bookingId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.booking.status).toBe('APPROVED');
    expect(approveRes.body.data.booking.invoices).toHaveLength(0);

    // 2b. Issuing an invoice before Admin confirms final price fails cleanly
    const prematureInv = await request
      .post(`/api/admin/bookings/${bookingId}/invoices`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ issueImmediately: true });
    expect(prematureInv.status).toBe(400);
    expect(prematureInv.body.code).toBe('FINAL_PRICE_REQUIRED');

    // 3. After photography session: Admin sets quantity=10, pricePerItem=300 -> Calculated Total = 3000,
    // then adjusts Final Agreed Price to 2800 with explicit reason and confirmation (still 0 invoices)
    const priceRes = await request
      .post(`/api/admin/bookings/${bookingId}/final-price`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        quantity: 10,
        pricePerItem: 300,
        finalAgreedPrice: 2800,
        adjustmentReason: 'Package bundle studio discount',
        confirm: true,
      });
    expect(priceRes.status).toBe(200);
    expect(priceRes.body.data.booking.financeSummary.itemQuantity).toBe(10);
    expect(priceRes.body.data.booking.financeSummary.pricePerItem).toBe('300');
    expect(priceRes.body.data.booking.financeSummary.calculatedTotal).toBe('3000');
    expect(priceRes.body.data.booking.financeSummary.totalPrice).toBe('2800');
    expect(priceRes.body.data.booking.invoices).toHaveLength(0);

    // 4. Admin explicitly clicks Create and Send Invoice -> creates single ISSUED invoice with historical item snapshot
    const invCreateRes = await request
      .post(`/api/admin/bookings/${bookingId}/invoices`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ issueImmediately: true });
    expect(invCreateRes.status).toBe(201);
    const generatedInv = invCreateRes.body.data.invoice;
    expect(generatedInv.status).toBe('ISSUED');
    expect(generatedInv.totalAmount).toBe('2800');
    expect(generatedInv.itemQuantity).toBe(10);
    expect(generatedInv.pricePerItem).toBe('300');
    expect(generatedInv.calculatedTotal).toBe('3000');
    expect(generatedInv.amountPaid).toBe('0');
    expect(generatedInv.balanceDue).toBe('2800');

    // Duplicate Create Invoice attempt is rejected cleanly -> DB count stays 1
    const dupInvRes = await request
      .post(`/api/admin/bookings/${bookingId}/invoices`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ issueImmediately: true });
    expect(dupInvRes.status).toBe(409);

    const dbInvoiceCount = await prisma.invoice.count({
      where: { bookingId: BigInt(bookingId) },
    });
    expect(dbInvoiceCount).toBe(1);

    // 5. Cannot mark delivered before payment requirements are satisfied
    const prematureDelivery = await request
      .post(`/api/admin/bookings/${bookingId}/mark-delivered`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ channel: 'TELEGRAM' });
    expect(prematureDelivery.status).toBe(400);
    expect(prematureDelivery.body.code).toBe('PAYMENT_NOT_SATISFIED');

    // 6. Invoice appears in Customer A portal with booking, service, quantity, pricePerItem; Customer B blocked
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
    expect(foundInv.itemQuantity).toBe(10);
    expect(foundInv.pricePerItem).toBe('300');

    const custBGet = await request
      .get(`/api/invoices/${generatedInv.id}`)
      .set('Authorization', `Bearer ${custBToken}`);
    expect(custBGet.status).toBe(403);

    // 7. Customer A uploads receipt -> stays UNDER_VERIFICATION with 0 paid
    const pay1Res = await request
      .post(`/api/invoices/${generatedInv.id}/payments`)
      .set('Authorization', `Bearer ${custAToken}`)
      .field('amount', '1000')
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
    expect(beforeVerifyInv.body.data.invoice.balanceDue).toBe('2800');

    // 8. Admin rejects fake submission -> balance unchanged
    const badPayRes = await request
      .post(`/api/invoices/${generatedInv.id}/payments`)
      .set('Authorization', `Bearer ${custAToken}`)
      .field('amount', '500')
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
    expect(rejectRes.body.data.invoice.balanceDue).toBe('2800');

    // 9. Admin approves partial installment (1000) -> balance=1800, PARTIALLY_PAID; duplicate approval blocked
    const approve1 = await request
      .post(`/api/admin/payments/${pay1.id}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVED', bankChecked: true });
    expect(approve1.status).toBe(200);
    expect(approve1.body.data.invoice.amountPaid).toBe('1000');
    expect(approve1.body.data.invoice.balanceDue).toBe('1800');
    expect(approve1.body.data.invoice.status).toBe('PARTIALLY_PAID');

    const dupApprove1 = await request
      .post(`/api/admin/payments/${pay1.id}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVED', bankChecked: true });
    expect(dupApprove1.status).toBe(409);

    // 10. Second installment (1800) approved -> amountPaid=2800, balanceDue=0, PAID, booking CONFIRMED
    const pay2Res = await request
      .post(`/api/invoices/${generatedInv.id}/payments`)
      .set('Authorization', `Bearer ${custAToken}`)
      .field('amount', '1800')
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
    expect(approve2.body.data.invoice.amountPaid).toBe('2800');
    expect(approve2.body.data.invoice.balanceDue).toBe('0');
    expect(approve2.body.data.invoice.status).toBe('PAID');

    // 11. Admin opens customer Telegram link & marks delivered -> status DELIVERED, booking COMPLETED, customer notified
    const bookingDetailRes = await request
      .get(`/api/admin/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(bookingDetailRes.status).toBe(200);
    expect(bookingDetailRes.body.data.booking.customer.telegramLink).toContain('https://t.me/');
    expect(bookingDetailRes.body.data.booking.financeSummary.isPaymentSatisfied).toBe(true);

    const deliverRes = await request
      .post(`/api/admin/bookings/${bookingId}/mark-delivered`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ channel: 'TELEGRAM', deliveryNotes: 'Sent 10 edited portraits on Telegram.' });
    expect(deliverRes.status).toBe(200);
    expect(deliverRes.body.data.delivery.status).toBe('DELIVERED');
    expect(deliverRes.body.data.delivery.deliveredAt).toBeTruthy();

    const custNotifsRes = await request
      .get('/api/notifications')
      .set('Authorization', `Bearer ${custAToken}`);
    expect(custNotifsRes.status).toBe(200);
    expect(
      custNotifsRes.body.data.items.some(
        (n: { type: string; message: string }) =>
          n.type === 'DELIVERY' &&
          n.message.includes('Your photographs have been delivered!')
      )
    ).toBe(true);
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
