import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import supertest from 'supertest';
import { UserRole } from '@prisma/client';
import app from '../app';
import { prisma } from '../config/prisma';
import { hashPassword } from '../utils/crypto';

const request = supertest(app);

const createdEmails: string[] = [];
const createdBookingIds: bigint[] = [];
let createdServiceId: bigint | null = null;

function uniqueEmail(prefix: string): string {
  const email = `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@test.psms.local`;
  createdEmails.push(email);
  return email;
}

describe('Admin Quotations & Contracts RBAC + Custom Booking Workflow', () => {
  let adminToken = '';
  let custAToken = '';
  let custBToken = '';
  let photoToken = '';
  let serviceId = '';

  beforeAll(async () => {
    const password = 'QuotationRbac123!';
    const passwordHash = await hashPassword(password);

    const adminEmail = uniqueEmail('qt.admin');
    const custAEmail = uniqueEmail('qt.custa');
    const custBEmail = uniqueEmail('qt.custb');
    const photoEmail = uniqueEmail('qt.photo');

    await prisma.user.create({
      data: {
        fullName: 'Quotation Test Admin',
        email: adminEmail,
        passwordHash,
        role: UserRole.ADMIN,
        isActive: true,
        mustChangePassword: false,
      },
    });
    await prisma.user.create({
      data: {
        fullName: 'Quotation Customer A',
        email: custAEmail,
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
        customerProfile: { create: { address: 'Addis Ababa' } },
      },
    });
    await prisma.user.create({
      data: {
        fullName: 'Quotation Customer B',
        email: custBEmail,
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
        customerProfile: { create: { address: 'Bole' } },
      },
    });
    await prisma.user.create({
      data: {
        fullName: 'Quotation Photographer',
        email: photoEmail,
        passwordHash,
        role: UserRole.PHOTOGRAPHER,
        isActive: true,
        photographerProfile: { create: { specialization: 'Studio' } },
      },
    });

    const service = await prisma.service.create({
      data: {
        name: `Studio Photography ${Date.now()}`,
        basePrice: 5000,
        durationMinutes: 120,
        isActive: true,
      },
    });
    createdServiceId = service.id;
    serviceId = service.id.toString();

    const [aLogin, caLogin, cbLogin, pLogin] = await Promise.all([
      request.post('/api/auth/login').send({ email: adminEmail, password }),
      request.post('/api/auth/login').send({ email: custAEmail, password }),
      request.post('/api/auth/login').send({ email: custBEmail, password }),
      request.post('/api/auth/login').send({ email: photoEmail, password }),
    ]);

    adminToken = aLogin.body.data.token;
    custAToken = caLogin.body.data.token;
    custBToken = cbLogin.body.data.token;
    photoToken = pLogin.body.data.token;
  });

  afterAll(async () => {
    if (createdBookingIds.length > 0) {
      await prisma.invoice.deleteMany({ where: { bookingId: { in: createdBookingIds } } });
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
        await prisma.photographerProfile.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    }
    await prisma.$disconnect();
  });

  it('authorizes ADMIN on quotation & contract endpoints, enforces CUSTOMER isolation, and blocks PHOTOGRAPHER/unauthenticated access', async () => {
    // Customer A creates CUSTOM booking -> Admin approves it (APPROVED, no invoice yet)
    const bkRes = await request
      .post('/api/bookings')
      .set('Authorization', `Bearer ${custAToken}`)
      .send({
        serviceId,
        requestedDate: '2027-09-01',
        bookingType: 'CUSTOM',
        customerRequirements: 'Editorial portrait session',
        submitImmediately: true,
      });
    expect(bkRes.status).toBe(201);
    const bookingId = bkRes.body.data.booking.id as string;
    const bookingNumber = bkRes.body.data.booking.bookingNumber as string;
    createdBookingIds.push(BigInt(bookingId));

    const approveRes = await request
      .patch(`/api/admin/bookings/${bookingId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.booking.status).toBe('APPROVED');
    expect(approveRes.body.data.booking.invoices).toHaveLength(0);

    // 1. Unauthenticated access rejected with 401
    const unauthAdminList = await request.get('/api/admin/quotations');
    expect(unauthAdminList.status).toBe(401);
    const unauthBookingQuotes = await request.get(`/api/bookings/${bookingId}/quotations`);
    expect(unauthBookingQuotes.status).toBe(401);

    // 2. ADMIN can fetch booking quotations via BOTH /api/bookings/:id/quotations and /api/admin/bookings/:id/quotations (no 403!)
    const adminBookingQuotes = await request
      .get(`/api/bookings/${bookingId}/quotations`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminBookingQuotes.status).toBe(200);
    expect(adminBookingQuotes.body.data.quotations).toEqual([]);

    // 3. ADMIN creates a DRAFT quotation -> Customer cannot see DRAFT, no invoice yet
    const draftQuoteRes = await request
      .post(`/api/admin/bookings/${bookingId}/quotations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        items: [{ description: 'Custom Studio Package', quantity: 1, unitPrice: 14500 }],
        discountAmount: 500,
        taxAmount: 0,
        sendImmediately: false,
      });
    expect(draftQuoteRes.status).toBe(201);
    const quoteId = draftQuoteRes.body.data.quotation.id as string;
    expect(draftQuoteRes.body.data.quotation.status).toBe('DRAFT');
    expect(draftQuoteRes.body.data.quotation.totalAmount).toBe('14000');

    const custDraftCheck = await request
      .get(`/api/bookings/${bookingId}/quotations`)
      .set('Authorization', `Bearer ${custAToken}`);
    expect(custDraftCheck.status).toBe(200);
    expect(custDraftCheck.body.data.quotations).toHaveLength(0);

    // Customer booking list/detail must also strip DRAFT quotations before returning
    const custBookingListDuringDraft = await request
      .get('/api/bookings')
      .set('Authorization', `Bearer ${custAToken}`);
    expect(custBookingListDuringDraft.status).toBe(200);
    const custBookingRowDuringDraft = custBookingListDuringDraft.body.data.items.find(
      (b: { id: string }) => b.id === bookingId
    );
    expect(custBookingRowDuringDraft?.quotations).toHaveLength(0);

    // 4. ADMIN lists all quotations via GET /api/admin/quotations with search filter
    const adminListAll = await request
      .get('/api/admin/quotations')
      .query({ search: bookingNumber })
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminListAll.status).toBe(200);
    expect(adminListAll.body.data.items.some((q: { id: string }) => q.id === quoteId)).toBe(true);

    // 5. ADMIN sends DRAFT quotation to customer -> SENT
    const sendRes = await request
      .patch(`/api/admin/quotations/${quoteId}/send`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(sendRes.status).toBe(200);
    expect(sendRes.body.data.quotation.status).toBe('SENT');

    // 6. PHOTOGRAPHER cannot access Admin quotation endpoints (403)
    const photoAdminList = await request
      .get('/api/admin/quotations')
      .set('Authorization', `Bearer ${photoToken}`);
    expect(photoAdminList.status).toBe(403);
    const photoBookingQuotes = await request
      .get(`/api/bookings/${bookingId}/quotations`)
      .set('Authorization', `Bearer ${photoToken}`);
    expect(photoBookingQuotes.status).toBe(403);
    const photoCreateQuote = await request
      .post(`/api/admin/bookings/${bookingId}/quotations`)
      .set('Authorization', `Bearer ${photoToken}`)
      .send({
        items: [{ description: 'Unauthorized', quantity: 1, unitPrice: 100 }],
      });
    expect(photoCreateQuote.status).toBe(403);

    // 7. CUSTOMER B cannot view or respond to Customer A's quotation (403)
    const custBQuotes = await request
      .get(`/api/bookings/${bookingId}/quotations`)
      .set('Authorization', `Bearer ${custBToken}`);
    expect(custBQuotes.status).toBe(403);
    const custBRespond = await request
      .post(`/api/quotations/${quoteId}/respond`)
      .set('Authorization', `Bearer ${custBToken}`)
      .send({ decision: 'ACCEPT' });
    expect(custBRespond.status).toBe(403);

    // CUSTOMER cannot call ADMIN quotation endpoints (403)
    const custAAdminList = await request
      .get('/api/admin/quotations')
      .set('Authorization', `Bearer ${custAToken}`);
    expect(custAAdminList.status).toBe(403);

    // ADMIN cannot impersonate customer to accept quotation (403)
    const adminImpersonateAccept = await request
      .post(`/api/quotations/${quoteId}/respond`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'ACCEPT' });
    expect(adminImpersonateAccept.status).toBe(403);

    // 8. ADMIN creates & sends a contract BEFORE quotation acceptance; ADMIN can read contract via /bookings/:id/contract
    const contractRes = await request
      .post(`/api/admin/bookings/${bookingId}/contract`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        contractText: 'Custom editorial photography terms and licensing.',
        sendImmediately: true,
      });
    expect(contractRes.status).toBe(201);
    const contractId = contractRes.body.data.contract.id as string;

    const adminGetContract = await request
      .get(`/api/bookings/${bookingId}/contract`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminGetContract.status).toBe(200);
    expect(adminGetContract.body.data.contract.id).toBe(contractId);

    // 9. Customer A views & accepts quotation; since SENT contract is not yet accepted, no invoice yet
    const custAQuotes = await request
      .get(`/api/bookings/${bookingId}/quotations`)
      .set('Authorization', `Bearer ${custAToken}`);
    expect(custAQuotes.status).toBe(200);
    expect(custAQuotes.body.data.quotations).toHaveLength(1);

    const acceptQuoteRes = await request
      .post(`/api/quotations/${quoteId}/respond`)
      .set('Authorization', `Bearer ${custAToken}`)
      .send({ decision: 'ACCEPT' });
    expect(acceptQuoteRes.status).toBe(200);

    const invBeforeContract = await request
      .get('/api/invoices')
      .set('Authorization', `Bearer ${custAToken}`);
    expect(
      invBeforeContract.body.data.items.some((i: { bookingId: string }) => i.bookingId === bookingId)
    ).toBe(false);

    // Once Customer A accepts the contract, quotation-priced invoice (14000) is issued!
    const acceptContractRes = await request
      .post(`/api/contracts/${contractId}/respond`)
      .set('Authorization', `Bearer ${custAToken}`)
      .send({ decision: 'ACCEPT' });
    expect(acceptContractRes.status).toBe(200);

    const invAfterContract = await request
      .get('/api/invoices')
      .set('Authorization', `Bearer ${custAToken}`);
    const issuedInv = invAfterContract.body.data.items.find(
      (i: { bookingId: string }) => i.bookingId === bookingId
    );
    expect(issuedInv).toBeDefined();
    expect(issuedInv.totalAmount).toBe('14000');
    expect(issuedInv.status).toBe('ISSUED');

    // Duplicate response on already accepted quotation is blocked
    const dupAcceptRes = await request
      .post(`/api/quotations/${quoteId}/respond`)
      .set('Authorization', `Bearer ${custAToken}`)
      .send({ decision: 'ACCEPT' });
    expect(dupAcceptRes.status).toBe(400);
    expect(dupAcceptRes.body.code).toBe('INVALID_QUOTATION_STATUS');
  });

  it('issues invoice immediately when customer accepts a CUSTOM quotation without contract and rejects expired quotations', async () => {
    const bkRes = await request
      .post('/api/bookings')
      .set('Authorization', `Bearer ${custAToken}`)
      .send({
        serviceId,
        requestedDate: '2027-10-05',
        bookingType: 'CUSTOM',
        customerRequirements: 'Studio corporate portraits',
        submitImmediately: true,
      });
    expect(bkRes.status).toBe(201);
    const bookingId = bkRes.body.data.booking.id as string;
    createdBookingIds.push(BigInt(bookingId));

    const approveRes = await request
      .patch(`/api/admin/bookings/${bookingId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE' });
    expect(approveRes.status).toBe(200);

    // 1. Expired quotation cannot be accepted
    const expiredQuoteRes = await request
      .post(`/api/admin/bookings/${bookingId}/quotations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        items: [{ description: 'Expired quote item', quantity: 1, unitPrice: 9000 }],
        validUntil: '2020-01-01T00:00:00.000Z',
        sendImmediately: true,
      });
    expect(expiredQuoteRes.status).toBe(201);
    const expiredQuoteId = expiredQuoteRes.body.data.quotation.id as string;

    const acceptExpiredRes = await request
      .post(`/api/quotations/${expiredQuoteId}/respond`)
      .set('Authorization', `Bearer ${custAToken}`)
      .send({ decision: 'ACCEPT' });
    expect(acceptExpiredRes.status).toBe(400);
    expect(acceptExpiredRes.body.code).toBe('QUOTATION_EXPIRED');

    // 2. Valid custom quotation without contract issues invoice immediately on acceptance
    const validQuoteRes = await request
      .post(`/api/admin/bookings/${bookingId}/quotations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        items: [
          { description: 'Studio Photography Session', quantity: 1, unitPrice: 12000 },
          { description: 'Retouching Add-on', quantity: 2, unitPrice: 500 },
        ],
        discountAmount: 1000,
        taxAmount: 0,
        terms: '30% deposit required prior to booking confirmation.',
        validUntil: '2028-12-31T23:59:59.000Z',
        sendImmediately: true,
      });
    expect(validQuoteRes.status).toBe(201);
    const validQuoteId = validQuoteRes.body.data.quotation.id as string;

    const acceptValidRes = await request
      .post(`/api/quotations/${validQuoteId}/respond`)
      .set('Authorization', `Bearer ${custAToken}`)
      .send({ decision: 'ACCEPT' });
    expect(acceptValidRes.status).toBe(200);
    expect(acceptValidRes.body.data.quotation.status).toBe('ACCEPTED');
    expect(acceptValidRes.body.data.quotation.respondedAt).toBeTruthy();

    // Invoice is issued immediately and visible to Customer A on GET /api/invoices & booking detail
    const [invRes, detailRes] = await Promise.all([
      request.get('/api/invoices').set('Authorization', `Bearer ${custAToken}`),
      request.get(`/api/bookings/${bookingId}`).set('Authorization', `Bearer ${custAToken}`),
    ]);
    expect(invRes.status).toBe(200);
    const createdInv = invRes.body.data.items.find(
      (i: { bookingId: string }) => i.bookingId === bookingId
    );
    expect(createdInv).toBeDefined();
    expect(createdInv.totalAmount).toBe('12000');
    expect(createdInv.status).toBe('ISSUED');

    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.booking.invoices).toHaveLength(1);
    expect(detailRes.body.data.booking.quotations.some((q: { status: string }) => q.status === 'DRAFT')).toBe(false);
  });
});
