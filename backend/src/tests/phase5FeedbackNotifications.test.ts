import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import supertest from 'supertest';
import { BookingStatus, BookingType, UserRole } from '@prisma/client';
import app from '../app';
import { prisma } from '../config/prisma';
import { safeDispatchNotifications } from '../services/domainHelpers';
import { hashPassword } from '../utils/crypto';
import { generateReferenceCode } from '../utils/refCode';

const request = supertest(app);

const createdEmails: string[] = [];
let createdServiceId: bigint | null = null;
let createdPackageId: bigint | null = null;
const createdBookingIds: bigint[] = [];
const createdFeedbackIds: bigint[] = [];
const createdJobIds: bigint[] = [];

function uniqueEmail(prefix: string): string {
  const email = `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@test.psms.local`;
  createdEmails.push(email);
  return email;
}

describe('Phase 5 — Customer Feedback & Notifications Center', () => {
  let adminToken = '';
  let custAToken = '';
  let custBToken = '';
  let photo1Token = '';
  let photo2Token = '';

  let adminUserId = 0n;
  let custAUserId = 0n;
  let custBUserId = 0n;
  let photo1UserId = 0n;
  let photo2UserId = 0n;
  let photo1ProfileId = '';
  let photo2ProfileId = '';

  let completedBookingId = '';
  let incompleteBookingId = '';
  let feedbackId = '';

  beforeAll(async () => {
    const password = 'Phase5Test123!';
    const passwordHash = await hashPassword(password);

    const adminEmail = uniqueEmail('p5.admin');
    const custBEmail = uniqueEmail('p5.custb');
    const photo1Email = uniqueEmail('p5.photo1');
    const photo2Email = uniqueEmail('p5.photo2');

    const admin = await prisma.user.create({
      data: {
        fullName: 'Phase 5 Admin',
        email: adminEmail,
        passwordHash,
        role: UserRole.ADMIN,
        isActive: true,
        mustChangePassword: false,
      },
    });
    adminUserId = admin.id;

    // Register Customer A via public endpoint to also trigger ADMIN_CUSTOMER_REGISTERED notification
    const custAEmail = uniqueEmail('p5.custa');
    const custAReg = await request.post('/api/auth/register').send({
      fullName: 'Phase 5 Customer A',
      email: custAEmail,
      password,
    });
    expect(custAReg.status).toBe(201);
    custAToken = custAReg.body.data.token;
    custAUserId = BigInt(custAReg.body.data.user.id);

    const custB = await prisma.user.create({
      data: {
        fullName: 'Phase 5 Customer B',
        email: custBEmail,
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
        customerProfile: { create: {} },
      },
      include: { customerProfile: true },
    });
    custBUserId = custB.id;

    const photo1 = await prisma.user.create({
      data: {
        fullName: 'Phase 5 Photographer 1',
        email: photo1Email,
        passwordHash,
        role: UserRole.PHOTOGRAPHER,
        isActive: true,
        photographerProfile: { create: { specialization: 'Portraits' } },
      },
      include: { photographerProfile: true },
    });
    photo1UserId = photo1.id;
    photo1ProfileId = photo1.photographerProfile!.id.toString();

    const photo2 = await prisma.user.create({
      data: {
        fullName: 'Phase 5 Photographer 2',
        email: photo2Email,
        passwordHash,
        role: UserRole.PHOTOGRAPHER,
        isActive: true,
        photographerProfile: { create: { specialization: 'Weddings' } },
      },
      include: { photographerProfile: true },
    });
    photo2UserId = photo2.id;
    photo2ProfileId = photo2.photographerProfile!.id.toString();

    const service = await prisma.service.create({
      data: {
        name: `Phase5 Service ${Date.now()}`,
        basePrice: 5000,
        durationMinutes: 90,
        isActive: true,
      },
    });
    createdServiceId = service.id;

    const pkg = await prisma.servicePackage.create({
      data: {
        serviceId: service.id,
        name: `Phase5 Package ${Date.now()}`,
        price: 5000,
        includedPhotos: 20,
        durationMinutes: 90,
        isActive: true,
      },
    });
    createdPackageId = pkg.id;

    const custAProfile = await prisma.customerProfile.findUniqueOrThrow({
      where: { userId: custAUserId },
    });

    const completedBooking = await prisma.booking.create({
      data: {
        bookingNumber: generateReferenceCode('BK'),
        customerId: custAProfile.id,
        serviceId: service.id,
        requestedDate: new Date('2026-12-01T00:00:00.000Z'),
        bookingType: BookingType.CUSTOM,
        status: BookingStatus.COMPLETED,
      },
    });
    completedBookingId = completedBooking.id.toString();
    createdBookingIds.push(completedBooking.id);

    const incompleteBooking = await prisma.booking.create({
      data: {
        bookingNumber: generateReferenceCode('BK'),
        customerId: custAProfile.id,
        serviceId: service.id,
        requestedDate: new Date('2027-02-01T00:00:00.000Z'),
        bookingType: BookingType.CUSTOM,
        status: BookingStatus.PENDING_APPROVAL,
      },
    });
    incompleteBookingId = incompleteBooking.id.toString();
    createdBookingIds.push(incompleteBooking.id);

    const [aLogin, bLogin, p1Login, p2Login] = await Promise.all([
      request.post('/api/auth/login').send({ email: adminEmail, password }),
      request.post('/api/auth/login').send({ email: custBEmail, password }),
      request.post('/api/auth/login').send({ email: photo1Email, password }),
      request.post('/api/auth/login').send({ email: photo2Email, password }),
    ]);

    adminToken = aLogin.body.data.token;
    custBToken = bLogin.body.data.token;
    photo1Token = p1Login.body.data.token;
    photo2Token = p2Login.body.data.token;
  });

  afterAll(async () => {
    const users = await prisma.user.findMany({
      where: { email: { in: createdEmails } },
      select: { id: true },
    });
    const userIds = users.map((u) => u.id);

    // Also remove any notifications triggered for seeded admins pointing to our test entities
    const trackedEntityIds = [...userIds, ...createdBookingIds, ...createdFeedbackIds, ...createdJobIds];
    if (trackedEntityIds.length > 0) {
      await prisma.notification.deleteMany({
        where: {
          OR: [
            { userId: { in: userIds } },
            { relatedEntityId: { in: trackedEntityIds } },
          ],
        },
      });
    }

    if (createdFeedbackIds.length > 0) {
      await prisma.feedback.deleteMany({ where: { id: { in: createdFeedbackIds } } });
    }
    if (createdJobIds.length > 0) {
      await prisma.gallery.deleteMany({ where: { jobId: { in: createdJobIds } } });
      await prisma.jobAssignment.deleteMany({ where: { jobId: { in: createdJobIds } } });
      await prisma.photographyJob.deleteMany({ where: { id: { in: createdJobIds } } });
    }
    if (createdBookingIds.length > 0) {
      const bookingInvoices = await prisma.invoice.findMany({
        where: { bookingId: { in: createdBookingIds } },
        select: { id: true },
      });
      const invoiceIds = bookingInvoices.map((i) => i.id);
      if (invoiceIds.length > 0) {
        await prisma.notification.deleteMany({
          where: { relatedEntityId: { in: invoiceIds } },
        });
        await prisma.invoice.deleteMany({ where: { id: { in: invoiceIds } } });
      }
      await prisma.booking.deleteMany({ where: { id: { in: createdBookingIds } } });
    }
    if (createdPackageId) {
      await prisma.servicePackage.deleteMany({ where: { id: createdPackageId } });
    }
    if (createdServiceId) {
      await prisma.service.deleteMany({ where: { id: createdServiceId } });
    }
    if (userIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.customerProfile.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.photographerProfile.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }

    await prisma.$disconnect();
  });

  it('enforces Customer Feedback validation, ownership, duplicate prevention, and Admin moderation', async () => {
    // 1. Validation: rating bounds & short comment rejected
    const badRating = await request
      .post('/api/feedback')
      .set('Authorization', `Bearer ${custAToken}`)
      .send({ bookingId: completedBookingId, rating: 6, comment: 'Great photos!' });
    expect(badRating.status).toBe(400);

    const shortComment = await request
      .post('/api/feedback')
      .set('Authorization', `Bearer ${custAToken}`)
      .send({ bookingId: completedBookingId, rating: 5, comment: 'ok' });
    expect(shortComment.status).toBe(400);

    // 2. Incomplete booking rejected
    const incompleteAttempt = await request
      .post('/api/feedback')
      .set('Authorization', `Bearer ${custAToken}`)
      .send({
        bookingId: incompleteBookingId,
        rating: 5,
        comment: 'Cannot review before completion.',
      });
    expect(incompleteAttempt.status).toBe(400);
    expect(incompleteAttempt.body.code).toBe('BOOKING_NOT_COMPLETED');

    // 3. Role & ownership isolation
    const custBAttempt = await request
      .post('/api/feedback')
      .set('Authorization', `Bearer ${custBToken}`)
      .send({
        bookingId: completedBookingId,
        rating: 1,
        comment: 'Trying to review another customer booking.',
      });
    expect(custBAttempt.status).toBe(403);

    const photoAttempt = await request
      .post('/api/feedback')
      .set('Authorization', `Bearer ${photo1Token}`)
      .send({
        bookingId: completedBookingId,
        rating: 5,
        comment: 'Photographer cannot submit customer feedback.',
      });
    expect(photoAttempt.status).toBe(403);

    // 4. Customer A submits valid feedback
    const createRes = await request
      .post('/api/feedback')
      .set('Authorization', `Bearer ${custAToken}`)
      .send({
        bookingId: completedBookingId,
        rating: 4,
        comment: 'Wonderful studio lighting and very helpful direction.',
      });
    expect(createRes.status).toBe(201);
    feedbackId = createRes.body.data.feedback.id as string;
    createdFeedbackIds.push(BigInt(feedbackId));

    // 5. Duplicate feedback blocked
    const dupRes = await request
      .post('/api/feedback')
      .set('Authorization', `Bearer ${custAToken}`)
      .send({
        bookingId: completedBookingId,
        rating: 5,
        comment: 'Trying to submit a second review for same booking.',
      });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.code).toBe('FEEDBACK_ALREADY_EXISTS');

    // 6. Customer A can edit own feedback prior to Admin review
    const editRes = await request
      .patch(`/api/feedback/${feedbackId}`)
      .set('Authorization', `Bearer ${custAToken}`)
      .send({
        rating: 5,
        comment: 'Updated: Exceptional studio experience from start to finish!',
      });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.feedback.rating).toBe(5);

    // 7. Customer & Photographer blocked from Admin feedback endpoint
    const custAdminFb = await request
      .get('/api/admin/feedback')
      .set('Authorization', `Bearer ${custAToken}`);
    const photoAdminFb = await request
      .get('/api/admin/feedback')
      .set('Authorization', `Bearer ${photo1Token}`);
    expect(custAdminFb.status).toBe(403);
    expect(photoAdminFb.status).toBe(403);

    // 8. Admin lists with rating filter & checks genuine averageRating
    const adminList = await request
      .get('/api/admin/feedback?rating=5')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.data.items.some((f: any) => f.id === feedbackId)).toBe(true);
    expect(typeof adminList.body.data.stats.averageRating).toBe('number');

    // 9. Admin marks reviewed and adds response -> customer edit becomes locked
    const reviewRes = await request
      .patch(`/api/admin/feedback/${feedbackId}/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        markReviewed: true,
        adminResponse: 'Thank you for choosing Deva Photography!',
      });
    expect(reviewRes.status).toBe(200);
    expect(reviewRes.body.data.feedback.reviewedAt).not.toBeNull();
    expect(reviewRes.body.data.feedback.adminResponse).toBe(
      'Thank you for choosing Deva Photography!'
    );

    const lockedEdit = await request
      .patch(`/api/feedback/${feedbackId}`)
      .set('Authorization', `Bearer ${custAToken}`)
      .send({ rating: 3 });
    expect(lockedEdit.status).toBe(400);
    expect(lockedEdit.body.code).toBe('FEEDBACK_EDIT_LOCKED');

    // 10. Admin moderation requires reason when hiding and preserves record + audit history
    const badMod = await request
      .patch(`/api/admin/feedback/${feedbackId}/moderate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isHidden: true, moderationReason: 'ab' });
    expect(badMod.status).toBe(400);

    const hideRes = await request
      .patch(`/api/admin/feedback/${feedbackId}/moderate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isHidden: true, moderationReason: 'Testing moderation audit retention' });
    expect(hideRes.status).toBe(200);
    expect(hideRes.body.data.feedback.isHidden).toBe(true);

    const auditCount = await prisma.auditLog.count({
      where: { entityType: 'feedback', entityId: BigInt(feedbackId) },
    });
    expect(auditCount).toBeGreaterThanOrEqual(4);
  });

  it('creates deduplicated role-scoped notifications and enforces read/unread ownership', async () => {
    // 1. Trigger booking submission & decision + job assignment notifications
    const bkRes = await request
      .post('/api/bookings')
      .set('Authorization', `Bearer ${custAToken}`)
      .send({
        serviceId: createdServiceId!.toString(),
        packageId: createdPackageId!.toString(),
        requestedDate: '2027-04-10',
        bookingType: 'STANDARD',
        submitImmediately: true,
      });
    expect(bkRes.status).toBe(201);
    const bookingId = bkRes.body.data.booking.id as string;
    createdBookingIds.push(BigInt(bookingId));

    const decRes = await request
      .patch(`/api/admin/bookings/${bookingId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE' });
    expect(decRes.status).toBe(200);

    const confirmRes = await request
      .patch(`/api/admin/bookings/${bookingId}/confirm`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ waiveDeposit: true, waiveReason: 'Phase 5 notification test' });
    expect(confirmRes.status).toBe(200);

    // Job assignment + reassignment triggers Photographer 1 & 2 notifications
    const jobRes = await request
      .post(`/api/admin/bookings/${bookingId}/job`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ photographerProfileId: photo1ProfileId });
    expect(jobRes.status).toBe(201);
    const jobId = jobRes.body.data.job.id as string;
    createdJobIds.push(BigInt(jobId));

    const reassignRes = await request
      .post(`/api/admin/jobs/${jobId}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ photographerProfileId: photo2ProfileId, replaceExisting: true });
    expect(reassignRes.status).toBe(200);

    // 2. Deduplication test: dispatching identical (userId, eventKey) twice stores 1 row
    const dedupKey = `P5_DEDUP_TEST:${Date.now()}`;
    await safeDispatchNotifications([
      {
        userId: custAUserId,
        title: 'Dedup Event',
        message: 'First dispatch',
        type: 'BOOKING',
        eventKey: dedupKey,
      },
    ]);
    await safeDispatchNotifications([
      {
        userId: custAUserId,
        title: 'Dedup Event',
        message: 'Duplicate dispatch',
        type: 'BOOKING',
        eventKey: dedupKey,
      },
    ]);
    const dedupCount = await prisma.notification.count({
      where: { userId: custAUserId, eventKey: dedupKey },
    });
    expect(dedupCount).toBe(1);

    // 3. Admin sees ADMIN notifications (registration, booking request, feedback)
    const adminNotifs = await request
      .get('/api/notifications')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminNotifs.status).toBe(200);
    expect(adminNotifs.body.data.items.some((n: any) => n.type === 'USER')).toBe(true);
    expect(adminNotifs.body.data.items.some((n: any) => n.type === 'FEEDBACK')).toBe(true);
    expect(adminNotifs.body.data.items.every((n: any) => BigInt(n.userId) === adminUserId)).toBe(
      true
    );

    // 4. Photographer sees JOB notifications only, NEVER PAYMENT or ADMIN notifications
    const p1Notifs = await request
      .get('/api/notifications')
      .set('Authorization', `Bearer ${photo1Token}`);
    const p2Notifs = await request
      .get('/api/notifications')
      .set('Authorization', `Bearer ${photo2Token}`);
    expect(p1Notifs.status).toBe(200);
    expect(p2Notifs.status).toBe(200);
    expect(p1Notifs.body.data.items.every((n: any) => BigInt(n.userId) === photo1UserId)).toBe(
      true
    );
    expect(p1Notifs.body.data.items.some((n: any) => n.type === 'PAYMENT')).toBe(false);
    expect(p2Notifs.body.data.items.some((n: any) => n.type === 'JOB')).toBe(true);
    expect(p2Notifs.body.data.items.some((n: any) => n.type === 'PAYMENT')).toBe(false);

    // 5. Customer A notifications & unread filter + ownership restriction
    const custANotifs = await request
      .get('/api/notifications?unreadOnly=true')
      .set('Authorization', `Bearer ${custAToken}`);
    expect(custANotifs.status).toBe(200);
    expect(custANotifs.body.data.items.length).toBeGreaterThanOrEqual(3);
    expect(
      custANotifs.body.data.items.every((n: any) => BigInt(n.userId) === custAUserId)
    ).toBe(true);

    const firstCustNotifId = custANotifs.body.data.items[0].id as string;

    // Customer B cannot mark Customer A's notification read
    const otherMarkAttempt = await request
      .patch(`/api/notifications/${firstCustNotifId}/read`)
      .set('Authorization', `Bearer ${custBToken}`);
    expect(otherMarkAttempt.status).toBe(403);

    // Customer A marks one read
    const markOneRes = await request
      .patch(`/api/notifications/${firstCustNotifId}/read`)
      .set('Authorization', `Bearer ${custAToken}`);
    expect(markOneRes.status).toBe(200);
    expect(markOneRes.body.data.notification.readAt).not.toBeNull();

    const countBeforeAll = await request
      .get('/api/notifications/unread-count')
      .set('Authorization', `Bearer ${custAToken}`);
    expect(countBeforeAll.status).toBe(200);
    expect(countBeforeAll.body.data.unreadCount).toBe(
      custANotifs.body.data.unreadCount - 1
    );

    // Customer A marks all read -> unreadCount becomes 0, while Admin's unread stays untouched
    const adminUnreadBefore = (
      await request
        .get('/api/notifications/unread-count')
        .set('Authorization', `Bearer ${adminToken}`)
    ).body.data.unreadCount;

    const markAllRes = await request
      .patch('/api/notifications/read-all')
      .set('Authorization', `Bearer ${custAToken}`);
    expect(markAllRes.status).toBe(200);
    expect(markAllRes.body.data.unreadCount).toBe(0);

    const adminUnreadAfter = (
      await request
        .get('/api/notifications/unread-count')
        .set('Authorization', `Bearer ${adminToken}`)
    ).body.data.unreadCount;
    expect(adminUnreadAfter).toBe(adminUnreadBefore);
    expect(custBUserId).toBeGreaterThan(0n);
    expect(photo2UserId).toBeGreaterThan(0n);
  });
});
