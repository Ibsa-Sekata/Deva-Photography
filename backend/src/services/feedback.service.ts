import { BookingStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { serializeData } from '../utils/serializer';
import { recordAuditLog } from './audit.service';
import {
  notifyActiveAdmins,
  requireCustomerProfileId,
  safeDispatchNotifications,
} from './domainHelpers';
import {
  AdminModerateFeedbackInput,
  AdminReviewFeedbackInput,
  CreateFeedbackInput,
  ListAdminFeedbackQuery,
  UpdateFeedbackInput,
} from '../validators/feedback.validator';

const feedbackDetailInclude = {
  booking: {
    include: {
      service: { select: { id: true, name: true } },
      package: { select: { id: true, name: true } },
    },
  },
  customer: {
    include: {
      user: { select: { id: true, fullName: true, email: true, phone: true } },
    },
  },
  reviewedByUser: { select: { id: true, fullName: true } },
  moderatedByUser: { select: { id: true, fullName: true } },
};

export async function listMyCompletedBookingsWithFeedback(userId: bigint) {
  const customerId = await requireCustomerProfileId(userId);

  const completedBookings = await prisma.booking.findMany({
    where: {
      customerId,
      status: BookingStatus.COMPLETED,
    },
    include: {
      service: { select: { id: true, name: true } },
      package: { select: { id: true, name: true } },
      feedback: true,
    },
    orderBy: { updatedAt: 'desc' },
  });

  const submittedFeedback = completedBookings
    .filter((b) => b.feedback !== null)
    .map((b) => ({
      ...b.feedback!,
      canEdit: b.feedback!.reviewedAt === null && !b.feedback!.isHidden,
      booking: {
        id: b.id,
        bookingNumber: b.bookingNumber,
        requestedDate: b.requestedDate,
        location: b.location,
        service: b.service,
        package: b.package,
      },
    }));

  const eligibleBookings = completedBookings.map((b) => ({
    id: b.id,
    bookingNumber: b.bookingNumber,
    requestedDate: b.requestedDate,
    location: b.location,
    status: b.status,
    service: b.service,
    package: b.package,
    hasFeedback: b.feedback !== null,
    feedback: b.feedback
      ? {
          ...b.feedback,
          canEdit: b.feedback.reviewedAt === null && !b.feedback.isHidden,
        }
      : null,
  }));

  return serializeData({
    eligibleBookings,
    feedback: submittedFeedback,
  });
}

export async function createCustomerFeedback(input: {
  userId: bigint;
  data: CreateFeedbackInput;
  ipAddress?: string;
}) {
  const customerId = await requireCustomerProfileId(input.userId);

  const created = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: input.data.bookingId },
      include: { feedback: true, service: { select: { name: true } } },
    });

    if (!booking) {
      throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
    }
    if (booking.customerId !== customerId) {
      throw AppError.forbidden(
        'You can only submit feedback for your own bookings.',
        'FORBIDDEN'
      );
    }
    if (booking.status !== BookingStatus.COMPLETED) {
      throw AppError.badRequest(
        'Feedback can only be submitted after your booking is COMPLETED.',
        'BOOKING_NOT_COMPLETED'
      );
    }
    if (booking.feedback) {
      throw AppError.conflict(
        'Feedback has already been submitted for this booking.',
        'FEEDBACK_ALREADY_EXISTS'
      );
    }

    const feedback = await tx.feedback.create({
      data: {
        bookingId: booking.id,
        customerId,
        rating: input.data.rating,
        comment: input.data.comment,
      },
      include: feedbackDetailInclude,
    });

    await recordAuditLog({
      userId: input.userId,
      action: 'FEEDBACK_CREATED',
      entityType: 'feedback',
      entityId: feedback.id,
      newValues: {
        bookingId: booking.id,
        bookingNumber: booking.bookingNumber,
        rating: feedback.rating,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return { feedback, bookingNumber: booking.bookingNumber, serviceName: booking.service.name };
  });

  await notifyActiveAdmins({
    title: `New ${created.feedback.rating}-Star Customer Feedback`,
    message: `Feedback submitted for booking ${created.bookingNumber} (${created.serviceName}).`,
    type: 'FEEDBACK',
    relatedEntityType: 'feedback',
    relatedEntityId: created.feedback.id,
    eventKey: `ADMIN_FEEDBACK_SUBMITTED:${created.feedback.id}`,
  });

  return serializeData({
    ...created.feedback,
    canEdit: true,
  });
}

export async function updateCustomerFeedback(input: {
  userId: bigint;
  feedbackId: bigint;
  data: UpdateFeedbackInput;
  ipAddress?: string;
}) {
  const customerId = await requireCustomerProfileId(input.userId);

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.feedback.findUnique({
      where: { id: input.feedbackId },
      include: { booking: { select: { bookingNumber: true } } },
    });

    if (!existing) {
      throw AppError.notFound('Feedback record not found.', 'FEEDBACK_NOT_FOUND');
    }
    if (existing.customerId !== customerId) {
      throw AppError.forbidden('You can only edit your own feedback.', 'FORBIDDEN');
    }
    if (existing.isHidden || existing.reviewedAt !== null) {
      throw AppError.badRequest(
        'Feedback cannot be edited after it has been reviewed or moderated by studio Admin.',
        'FEEDBACK_EDIT_LOCKED'
      );
    }

    const saved = await tx.feedback.update({
      where: { id: existing.id },
      data: {
        ...(input.data.rating !== undefined && { rating: input.data.rating }),
        ...(input.data.comment !== undefined && { comment: input.data.comment }),
      },
      include: feedbackDetailInclude,
    });

    await recordAuditLog({
      userId: input.userId,
      action: 'FEEDBACK_UPDATED',
      entityType: 'feedback',
      entityId: saved.id,
      oldValues: { rating: existing.rating, comment: existing.comment },
      newValues: { rating: saved.rating, comment: saved.comment },
      ipAddress: input.ipAddress,
      tx,
    });

    return saved;
  });

  return serializeData({
    ...updated,
    canEdit: updated.reviewedAt === null && !updated.isHidden,
  });
}

export async function listAdminFeedback(query: ListAdminFeedbackQuery) {
  const where: Prisma.FeedbackWhereInput = {
    ...(query.rating !== undefined && { rating: query.rating }),
    ...(query.bookingId !== undefined && { bookingId: query.bookingId }),
    ...(query.bookingNumber && {
      booking: {
        bookingNumber: {
          contains: query.bookingNumber,
          mode: 'insensitive',
        },
      },
    }),
    ...(query.reviewed !== undefined && {
      reviewedAt: query.reviewed ? { not: null } : null,
    }),
    ...(query.hidden !== undefined && { isHidden: query.hidden }),
    ...((query.fromDate || query.toDate) && {
      createdAt: {
        ...(query.fromDate && { gte: new Date(`${query.fromDate}T00:00:00.000Z`) }),
        ...(query.toDate && { lte: new Date(`${query.toDate}T23:59:59.999Z`) }),
      },
    }),
  };

  const skip = (query.page - 1) * query.pageSize;

  const [items, total, totalAll, visibleStats, reviewedCount, hiddenCount, groupedRatings] =
    await Promise.all([
      prisma.feedback.findMany({
        where,
        include: feedbackDetailInclude,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.pageSize,
      }),
      prisma.feedback.count({ where }),
      prisma.feedback.count(),
      prisma.feedback.aggregate({
        where: { isHidden: false },
        _avg: { rating: true },
        _count: { _all: true },
      }),
      prisma.feedback.count({ where: { reviewedAt: { not: null } } }),
      prisma.feedback.count({ where: { isHidden: true } }),
      prisma.feedback.groupBy({
        by: ['rating'],
        where: { isHidden: false },
        _count: { _all: true },
      }),
    ]);

  const breakdown: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const row of groupedRatings) {
    breakdown[row.rating] = row._count._all;
  }

  const avg = visibleStats._avg.rating;

  return serializeData({
    items,
    stats: {
      totalCount: totalAll,
      visibleCount: visibleStats._count._all,
      reviewedCount,
      pendingReviewCount: Math.max(0, totalAll - reviewedCount),
      hiddenCount,
      averageRating: avg !== null ? Number(avg.toFixed(2)) : null,
      ratingBreakdown: breakdown,
    },
    pagination: {
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.ceil(total / query.pageSize) || 1,
    },
  });
}

export async function reviewAdminFeedback(input: {
  adminUserId: bigint;
  feedbackId: bigint;
  data: AdminReviewFeedbackInput;
  ipAddress?: string;
}) {
  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.feedback.findUnique({
      where: { id: input.feedbackId },
      include: {
        booking: { select: { bookingNumber: true } },
        customer: { select: { userId: true } },
      },
    });
    if (!existing) {
      throw AppError.notFound('Feedback record not found.', 'FEEDBACK_NOT_FOUND');
    }

    const now = new Date();
    const hasResponseText =
      input.data.adminResponse !== undefined &&
      input.data.adminResponse !== null &&
      input.data.adminResponse.trim().length > 0;

    const saved = await tx.feedback.update({
      where: { id: existing.id },
      data: {
        ...((input.data.markReviewed || hasResponseText) && {
          reviewedBy: input.adminUserId,
          reviewedAt: existing.reviewedAt ?? now,
        }),
        ...(input.data.adminResponse !== undefined && {
          adminResponse: hasResponseText ? input.data.adminResponse!.trim() : null,
          respondedAt: hasResponseText ? now : null,
        }),
      },
      include: feedbackDetailInclude,
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: hasResponseText ? 'FEEDBACK_REVIEWED_AND_RESPONDED' : 'FEEDBACK_REVIEWED',
      entityType: 'feedback',
      entityId: saved.id,
      oldValues: {
        reviewedAt: existing.reviewedAt,
        adminResponse: existing.adminResponse,
      },
      newValues: {
        reviewedAt: saved.reviewedAt,
        adminResponse: saved.adminResponse,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return {
      saved,
      customerUserId: existing.customer.userId,
      bookingNumber: existing.booking.bookingNumber,
      responded: hasResponseText,
    };
  });

  if (result.responded) {
    await safeDispatchNotifications([
      {
        userId: result.customerUserId,
        title: `Studio Response to Your Feedback`,
        message: `Deva Photography responded to your feedback for booking ${result.bookingNumber}.`,
        type: 'FEEDBACK',
        relatedEntityType: 'feedback',
        relatedEntityId: result.saved.id,
        eventKey: `CUSTOMER_FEEDBACK_RESPONSE:${result.saved.id}:${result.saved.respondedAt?.getTime() ?? Date.now()}`,
      },
    ]);
  }

  return serializeData(result.saved);
}

export async function moderateAdminFeedback(input: {
  adminUserId: bigint;
  feedbackId: bigint;
  data: AdminModerateFeedbackInput;
  ipAddress?: string;
}) {
  const saved = await prisma.$transaction(async (tx) => {
    const existing = await tx.feedback.findUnique({
      where: { id: input.feedbackId },
    });
    if (!existing) {
      throw AppError.notFound('Feedback record not found.', 'FEEDBACK_NOT_FOUND');
    }

    const updated = await tx.feedback.update({
      where: { id: existing.id },
      data: {
        isHidden: input.data.isHidden,
        moderationReason: input.data.isHidden ? input.data.moderationReason ?? null : null,
        moderatedBy: input.adminUserId,
        moderatedAt: new Date(),
        ...(existing.reviewedAt === null && {
          reviewedBy: input.adminUserId,
          reviewedAt: new Date(),
        }),
      },
      include: feedbackDetailInclude,
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: input.data.isHidden ? 'FEEDBACK_MODERATED_HIDDEN' : 'FEEDBACK_MODERATED_RESTORED',
      entityType: 'feedback',
      entityId: updated.id,
      oldValues: {
        isHidden: existing.isHidden,
        moderationReason: existing.moderationReason,
      },
      newValues: {
        isHidden: updated.isHidden,
        moderationReason: updated.moderationReason,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return updated;
  });

  return serializeData(saved);
}

export async function deleteFeedbackByAdmin(input: {
  adminUserId: bigint;
  feedbackId: bigint;
  ipAddress?: string;
}) {
  const deleted = await prisma.$transaction(async (tx) => {
    const existing = await tx.feedback.findUnique({
      where: { id: input.feedbackId },
      include: { booking: { select: { bookingNumber: true } } },
    });
    if (!existing) {
      throw AppError.notFound('Feedback record not found.', 'FEEDBACK_NOT_FOUND');
    }

    await tx.feedback.delete({ where: { id: existing.id } });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'FEEDBACK_DELETED',
      entityType: 'feedback',
      entityId: existing.id,
      oldValues: {
        bookingId: existing.bookingId,
        bookingNumber: existing.booking.bookingNumber,
        rating: existing.rating,
        comment: existing.comment,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return { deletedFeedbackId: existing.id, bookingNumber: existing.booking.bookingNumber };
  });

  return serializeData(deleted);
}
