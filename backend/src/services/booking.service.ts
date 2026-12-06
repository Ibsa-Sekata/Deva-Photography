import { BookingStatus, BookingType, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { generateReferenceCode } from '../utils/refCode';
import { serializeData } from '../utils/serializer';
import {
  AdminBookingDecisionInput,
  AdminConfirmBookingInput,
  AdminUpdateBookingStatusInput,
  CreateBookingInput,
  ListBookingsQuery,
} from '../validators/booking.validator';
import { recordAuditLog } from './audit.service';
import { createInvoiceInTx } from './billingPayment.service';
import {
  notifyActiveAdmins,
  notifyActiveJobPhotographer,
  requireCustomerProfileId,
  safeDispatchNotifications,
} from './domainHelpers';

const ALLOWED_BOOKING_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  DRAFT: [BookingStatus.PENDING_APPROVAL, BookingStatus.CANCELLED],
  PENDING_APPROVAL: [
    BookingStatus.APPROVED,
    BookingStatus.CHANGES_REQUESTED,
    BookingStatus.REJECTED,
    BookingStatus.AWAITING_QUOTATION,
    BookingStatus.CANCELLED,
  ],
  CHANGES_REQUESTED: [
    BookingStatus.PENDING_APPROVAL,
    BookingStatus.APPROVED,
    BookingStatus.REJECTED,
    BookingStatus.AWAITING_QUOTATION,
    BookingStatus.CANCELLED,
  ],
  APPROVED: [
    BookingStatus.AWAITING_QUOTATION,
    BookingStatus.AWAITING_CONTRACT,
    BookingStatus.AWAITING_PAYMENT,
    BookingStatus.CONFIRMED,
    BookingStatus.CANCELLED,
  ],
  REJECTED: [],
  AWAITING_QUOTATION: [BookingStatus.QUOTATION_SENT, BookingStatus.CANCELLED],
  QUOTATION_SENT: [
    BookingStatus.QUOTATION_ACCEPTED,
    BookingStatus.QUOTATION_REJECTED,
    BookingStatus.CANCELLED,
  ],
  QUOTATION_ACCEPTED: [
    BookingStatus.AWAITING_CONTRACT,
    BookingStatus.AWAITING_PAYMENT,
    BookingStatus.CONFIRMED,
    BookingStatus.CANCELLED,
  ],
  QUOTATION_REJECTED: [BookingStatus.AWAITING_QUOTATION, BookingStatus.QUOTATION_SENT, BookingStatus.CANCELLED],
  AWAITING_CONTRACT: [BookingStatus.AWAITING_PAYMENT, BookingStatus.CONFIRMED, BookingStatus.CANCELLED],
  AWAITING_PAYMENT: [BookingStatus.PARTIALLY_PAID, BookingStatus.CONFIRMED, BookingStatus.CANCELLED],
  PARTIALLY_PAID: [BookingStatus.CONFIRMED, BookingStatus.CANCELLED],
  CONFIRMED: [BookingStatus.IN_PROGRESS, BookingStatus.CANCELLED],
  IN_PROGRESS: [
    BookingStatus.AWAITING_CUSTOMER_REVIEW,
    BookingStatus.READY_FOR_PUBLICATION,
    BookingStatus.COMPLETED,
    BookingStatus.CANCELLED,
  ],
  AWAITING_CUSTOMER_REVIEW: [
    BookingStatus.REVISION_REQUESTED,
    BookingStatus.READY_FOR_PUBLICATION,
    BookingStatus.COMPLETED,
  ],
  REVISION_REQUESTED: [
    BookingStatus.IN_PROGRESS,
    BookingStatus.AWAITING_CUSTOMER_REVIEW,
    BookingStatus.READY_FOR_PUBLICATION,
  ],
  READY_FOR_PUBLICATION: [BookingStatus.COMPLETED],
  COMPLETED: [],
  CANCELLED: [],
};

export function assertValidBookingTransition(from: BookingStatus, to: BookingStatus): void {
  if (from === to) return;
  const allowed = ALLOWED_BOOKING_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw AppError.badRequest(
      `Invalid booking status transition from ${from} to ${to}.`,
      'INVALID_STATUS_TRANSITION'
    );
  }
}

function parseDateOnly(yyyyMmDd: string): Date {
  return new Date(`${yyyyMmDd}T00:00:00.000Z`);
}

function parseTimeOnly(hhMm?: string | null): Date | null {
  if (!hhMm) return null;
  const normalized = hhMm.length === 5 ? `${hhMm}:00` : hhMm;
  return new Date(`1970-01-01T${normalized}.000Z`);
}

const bookingInclude = {
  service: true,
  package: true,
  customer: {
    include: {
      user: {
        select: { id: true, fullName: true, email: true, phone: true },
      },
    },
  },
  quotations: {
    include: { items: true },
    orderBy: { versionNumber: 'desc' as const },
  },
  contract: true,
  invoices: {
    orderBy: { createdAt: 'desc' as const },
  },
  photographyJob: true,
};

function sanitizeBookingForCustomer<
  T extends {
    quotations?: Array<{ status: string }>;
    contract?: { status: string } | null;
  },
>(booking: T): T {
  return {
    ...booking,
    ...(Array.isArray(booking.quotations)
      ? { quotations: booking.quotations.filter((q) => q.status !== 'DRAFT') }
      : {}),
    ...(booking.contract && booking.contract.status === 'DRAFT'
      ? { contract: null }
      : {}),
  };
}

export async function createCustomerBooking(input: {
  userId: bigint;
  data: CreateBookingInput;
  ipAddress?: string;
}) {
  const customerId = await requireCustomerProfileId(input.userId);

  const service = await prisma.service.findFirst({
    where: { id: input.data.serviceId, isActive: true },
  });
  if (!service) {
    throw AppError.notFound('Active photography service not found.', 'SERVICE_NOT_FOUND');
  }

  if (input.data.bookingType === BookingType.STANDARD && !input.data.packageId) {
    throw AppError.badRequest(
      'Standard bookings require selecting an active package.',
      'PACKAGE_REQUIRED'
    );
  }

  if (input.data.packageId) {
    const pkg = await prisma.servicePackage.findFirst({
      where: {
        id: input.data.packageId,
        serviceId: input.data.serviceId,
        isActive: true,
      },
    });
    if (!pkg) {
      throw AppError.notFound(
        'Active package not found for the selected service.',
        'PACKAGE_NOT_FOUND'
      );
    }
  }

  const initialStatus = input.data.submitImmediately
    ? BookingStatus.PENDING_APPROVAL
    : BookingStatus.DRAFT;

  const created = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.create({
      data: {
        bookingNumber: generateReferenceCode('BK'),
        customerId,
        serviceId: input.data.serviceId,
        packageId: input.data.packageId ?? null,
        requestedDate: parseDateOnly(input.data.requestedDate),
        requestedStartTime: parseTimeOnly(input.data.requestedStartTime),
        location: input.data.location ?? null,
        customerRequirements: input.data.customerRequirements ?? null,
        bookingType: input.data.bookingType,
        status: initialStatus,
      },
      include: bookingInclude,
    });

    await recordAuditLog({
      userId: input.userId,
      action: 'BOOKING_CREATED',
      entityType: 'bookings',
      entityId: booking.id,
      newValues: {
        bookingNumber: booking.bookingNumber,
        bookingType: booking.bookingType,
        status: booking.status,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return booking;
  });

  if (created.status === BookingStatus.PENDING_APPROVAL) {
    await safeDispatchNotifications([
      {
        userId: input.userId,
        title: `Booking ${created.bookingNumber} Submitted`,
        message: `Your photography booking request for ${created.service.name} has been submitted for Admin review.`,
        type: 'BOOKING',
        relatedEntityType: 'bookings',
        relatedEntityId: created.id,
        eventKey: `BOOKING_SUBMITTED:${created.id}:${created.updatedAt.getTime()}`,
      },
    ]);
    await notifyActiveAdmins({
      title: `New Booking Request ${created.bookingNumber}`,
      message: `${created.customer.user.fullName} submitted a ${created.bookingType} booking request for ${created.service.name}.`,
      type: 'BOOKING',
      relatedEntityType: 'bookings',
      relatedEntityId: created.id,
      eventKey: `ADMIN_BOOKING_SUBMITTED:${created.id}:${created.updatedAt.getTime()}`,
    });
  }

  return serializeData(created);
}

export async function listCustomerBookings(userId: bigint, query: ListBookingsQuery) {
  const customerId = await requireCustomerProfileId(userId);
  const where: Prisma.BookingWhereInput = {
    customerId,
    ...(query.status && { status: query.status }),
    ...(query.bookingType && { bookingType: query.bookingType }),
  };

  const skip = (query.page - 1) * query.pageSize;
  const [items, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      include: bookingInclude,
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.pageSize,
    }),
    prisma.booking.count({ where }),
  ]);

  return serializeData({
    items: items.map(sanitizeBookingForCustomer),
    pagination: {
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.ceil(total / query.pageSize) || 1,
    },
  });
}

export async function getCustomerBookingById(userId: bigint, bookingId: bigint) {
  const customerId = await requireCustomerProfileId(userId);
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: bookingInclude,
  });

  if (!booking) {
    throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
  }
  if (booking.customerId !== customerId) {
    throw AppError.forbidden('You do not have access to this booking.', 'FORBIDDEN');
  }

  return serializeData(sanitizeBookingForCustomer(booking));
}

export async function submitCustomerBooking(input: {
  userId: bigint;
  bookingId: bigint;
  ipAddress?: string;
}) {
  const customerId = await requireCustomerProfileId(input.userId);

  const updated = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({ where: { id: input.bookingId } });
    if (!booking) {
      throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
    }
    if (booking.customerId !== customerId) {
      throw AppError.forbidden('You do not have access to this booking.', 'FORBIDDEN');
    }

    assertValidBookingTransition(booking.status, BookingStatus.PENDING_APPROVAL);

    const saved = await tx.booking.update({
      where: { id: booking.id },
      data: { status: BookingStatus.PENDING_APPROVAL },
      include: bookingInclude,
    });

    await recordAuditLog({
      userId: input.userId,
      action: 'BOOKING_SUBMITTED',
      entityType: 'bookings',
      entityId: booking.id,
      oldValues: { status: booking.status },
      newValues: { status: saved.status },
      ipAddress: input.ipAddress,
      tx,
    });

    return saved;
  });

  await safeDispatchNotifications([
    {
      userId: input.userId,
      title: `Booking ${updated.bookingNumber} Submitted`,
      message: `Your booking request for ${updated.service.name} has been submitted for Admin review.`,
      type: 'BOOKING',
      relatedEntityType: 'bookings',
      relatedEntityId: updated.id,
      eventKey: `BOOKING_SUBMITTED:${updated.id}:${updated.updatedAt.getTime()}`,
    },
  ]);
  await notifyActiveAdmins({
    title: `New Booking Request ${updated.bookingNumber}`,
    message: `${updated.customer.user.fullName} submitted booking ${updated.bookingNumber} (${updated.service.name}) for review.`,
    type: 'BOOKING',
    relatedEntityType: 'bookings',
    relatedEntityId: updated.id,
    eventKey: `ADMIN_BOOKING_SUBMITTED:${updated.id}:${updated.updatedAt.getTime()}`,
  });

  return serializeData(updated);
}

export async function cancelCustomerBooking(input: {
  userId: bigint;
  bookingId: bigint;
  reason?: string;
  ipAddress?: string;
}) {
  const customerId = await requireCustomerProfileId(input.userId);

  const updated = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({ where: { id: input.bookingId } });
    if (!booking) {
      throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
    }
    if (booking.customerId !== customerId) {
      throw AppError.forbidden('You do not have access to this booking.', 'FORBIDDEN');
    }

    const cancellableByCustomer = new Set<BookingStatus>([
      BookingStatus.DRAFT,
      BookingStatus.PENDING_APPROVAL,
      BookingStatus.CHANGES_REQUESTED,
      BookingStatus.QUOTATION_SENT,
      BookingStatus.AWAITING_PAYMENT,
    ]);
    if (!cancellableByCustomer.has(booking.status)) {
      throw AppError.badRequest(
        'This booking cannot be cancelled directly after confirmation or active work.',
        'CANCELLATION_NOT_ALLOWED'
      );
    }

    const saved = await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: BookingStatus.CANCELLED,
        rescheduleCancelNotes: input.reason ?? 'Cancelled by customer.',
      },
      include: bookingInclude,
    });

    await recordAuditLog({
      userId: input.userId,
      action: 'BOOKING_CANCELLED_BY_CUSTOMER',
      entityType: 'bookings',
      entityId: booking.id,
      oldValues: { status: booking.status },
      newValues: { status: BookingStatus.CANCELLED, reason: input.reason ?? null },
      ipAddress: input.ipAddress,
      tx,
    });

    return saved;
  });

  await notifyActiveAdmins({
    title: `Booking ${updated.bookingNumber} Cancelled`,
    message: `Customer cancelled booking ${updated.bookingNumber}.`,
    type: 'BOOKING',
    relatedEntityType: 'bookings',
    relatedEntityId: updated.id,
    eventKey: `ADMIN_BOOKING_CANCELLED:${updated.id}:${updated.updatedAt.getTime()}`,
  });

  if (updated.photographyJob) {
    await notifyActiveJobPhotographer({
      jobId: updated.photographyJob.id,
      title: `Booking ${updated.bookingNumber} Cancelled`,
      message: `The customer cancelled booking ${updated.bookingNumber}.`,
      type: 'BOOKING',
      relatedEntityType: 'photography_jobs',
      relatedEntityId: updated.photographyJob.id,
      eventKey: `PHOTO_BOOKING_CANCELLED:${updated.id}:${updated.updatedAt.getTime()}`,
    });
  }

  return serializeData(updated);
}

export async function listAdminBookings(query: ListBookingsQuery) {
  const where: Prisma.BookingWhereInput = {
    ...(query.status && { status: query.status }),
    ...(query.bookingType && { bookingType: query.bookingType }),
  };

  const skip = (query.page - 1) * query.pageSize;
  const [items, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      include: bookingInclude,
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.pageSize,
    }),
    prisma.booking.count({ where }),
  ]);

  return serializeData({
    items: items.map(sanitizeBookingForCustomer),
    pagination: {
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.ceil(total / query.pageSize) || 1,
    },
  });
}

export async function getAdminBookingById(bookingId: bigint) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: bookingInclude,
  });
  if (!booking) {
    throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
  }
  return serializeData(booking);
}

export async function decideBookingByAdmin(input: {
  adminUserId: bigint;
  bookingId: bigint;
  data: AdminBookingDecisionInput;
  ipAddress?: string;
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      include: { customer: true },
    });
    if (!booking) {
      throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
    }

    const targetStatus =
      input.data.decision === 'APPROVE'
        ? BookingStatus.APPROVED
        : input.data.decision === 'REQUIRE_QUOTATION'
          ? BookingStatus.AWAITING_QUOTATION
          : input.data.decision === 'REQUEST_CHANGES'
            ? BookingStatus.CHANGES_REQUESTED
            : BookingStatus.REJECTED;

    assertValidBookingTransition(booking.status, targetStatus);

    await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: targetStatus,
        adminDecisionBy: input.adminUserId,
        adminDecisionAt: new Date(),
        rejectionReason:
          input.data.decision === 'REJECT' ? input.data.rejectionReason ?? null : null,
        rescheduleCancelNotes: input.data.notes ?? booking.rescheduleCancelNotes,
      },
    });

    // Automatically generate an ISSUED invoice for approved STANDARD bookings
    // (transactional & idempotent; never silently confirms the booking, and
    // never creates a standard-price invoice for CUSTOM quotation bookings).
    let generatedInvoiceResult:
      | Awaited<ReturnType<typeof createInvoiceInTx>>
      | null = null;
    if (
      input.data.decision === 'APPROVE' &&
      booking.bookingType === BookingType.STANDARD
    ) {
      generatedInvoiceResult = await createInvoiceInTx({
        tx,
        actorUserId: input.adminUserId,
        bookingId: booking.id,
        issueImmediately: true,
        advanceBookingStatus: false,
        ipAddress: input.ipAddress,
      });
    }

    const saved = await tx.booking.findUniqueOrThrow({
      where: { id: booking.id },
      include: bookingInclude,
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: `BOOKING_${input.data.decision}`,
      entityType: 'bookings',
      entityId: booking.id,
      oldValues: { status: booking.status },
      newValues: {
        status: saved.status,
        rejectionReason: saved.rejectionReason,
        notes: input.data.notes ?? null,
        ...(generatedInvoiceResult && {
          invoiceNumber: generatedInvoiceResult.invoice.invoiceNumber,
        }),
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return {
      saved,
      customerUserId: booking.customer.userId,
      generatedInvoiceResult,
    };
  });

  const decisionMessages: Record<string, string> = {
    APPROVED: updated.generatedInvoiceResult
      ? `Great news! Your booking ${updated.saved.bookingNumber} has been approved and invoice ${updated.generatedInvoiceResult.invoice.invoiceNumber} is ready for payment.`
      : `Great news! Your booking ${updated.saved.bookingNumber} has been approved.`,
    AWAITING_QUOTATION: `Your custom booking ${updated.saved.bookingNumber} is approved for quotation preparation.`,
    CHANGES_REQUESTED: `Studio Admin requested updates for booking ${updated.saved.bookingNumber}${input.data.notes ? `: ${input.data.notes}` : '.'}`,
    REJECTED: `Your booking ${updated.saved.bookingNumber} could not be accepted${updated.saved.rejectionReason ? `: ${updated.saved.rejectionReason}` : '.'}`,
  };

  await safeDispatchNotifications([
    {
      userId: updated.customerUserId,
      title: `Booking ${updated.saved.bookingNumber} Update`,
      message:
        decisionMessages[updated.saved.status] ??
        `Your booking status is now ${updated.saved.status}.`,
      type: 'BOOKING',
      relatedEntityType: 'bookings',
      relatedEntityId: updated.saved.id,
      eventKey: `BOOKING_DECISION:${updated.saved.id}:${updated.saved.status}:${updated.saved.updatedAt.getTime()}`,
    },
    ...(updated.generatedInvoiceResult?.justIssued
      ? [
          {
            userId: updated.customerUserId,
            title: `Invoice ${updated.generatedInvoiceResult.invoice.invoiceNumber} Issued`,
            message: `Invoice ${updated.generatedInvoiceResult.invoice.invoiceNumber} for ${updated.generatedInvoiceResult.invoice.totalAmount.toFixed(2)} ${updated.generatedInvoiceResult.invoice.currencyCode} is ready for bank transfer payment.`,
            type: 'PAYMENT',
            relatedEntityType: 'invoices',
            relatedEntityId: updated.generatedInvoiceResult.invoice.id,
            eventKey: `INVOICE_ISSUED:${updated.generatedInvoiceResult.invoice.id}`,
          },
        ]
      : []),
  ]);

  return serializeData(updated.saved);
}

export async function confirmBookingByAdmin(input: {
  adminUserId: bigint;
  bookingId: bigint;
  data: AdminConfirmBookingInput;
  ipAddress?: string;
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      include: {
        customer: true,
        quotations: true,
        contract: true,
        invoices: true,
      },
    });
    if (!booking) {
      throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
    }

    assertValidBookingTransition(booking.status, BookingStatus.CONFIRMED);

    // Prerequisite 1: If CUSTOM booking, an ACCEPTED quotation is required
    if (booking.bookingType === BookingType.CUSTOM) {
      const hasAcceptedQuote = booking.quotations.some((q) => q.status === 'ACCEPTED');
      if (!hasAcceptedQuote) {
        throw AppError.badRequest(
          'Custom booking cannot be confirmed until a quotation is accepted by the customer.',
          'QUOTATION_NOT_ACCEPTED'
        );
      }
    }

    // Prerequisite 2: If a contract exists, it must be ACCEPTED
    if (booking.contract && booking.contract.status !== 'ACCEPTED') {
      throw AppError.badRequest(
        'Booking cannot be confirmed until the customer accepts the contract.',
        'CONTRACT_NOT_ACCEPTED'
      );
    }

    // Prerequisite 3: Configurable deposit threshold from studio_settings
    if (!input.data.waiveDeposit) {
      const settings = await tx.studioSetting.findFirst({ orderBy: { id: 'asc' } });
      const depositPct = settings ? settings.depositPercentage : new Prisma.Decimal('30.00');

      if (depositPct.gt(0)) {
        const activeInvoices = booking.invoices.filter((inv) => inv.status !== 'VOID');
        if (activeInvoices.length === 0) {
          throw AppError.badRequest(
            'An issued invoice with verified deposit payment is required before confirmation.',
            'INVOICE_REQUIRED'
          );
        }

        const totalInvoiced = activeInvoices.reduce(
          (sum, inv) => sum.plus(inv.totalAmount),
          new Prisma.Decimal(0)
        );
        const totalPaid = activeInvoices.reduce(
          (sum, inv) => sum.plus(inv.amountPaid),
          new Prisma.Decimal(0)
        );
        const requiredDeposit = totalInvoiced.mul(depositPct).div(100);

        if (totalPaid.lt(requiredDeposit)) {
          throw AppError.badRequest(
            `At least ${depositPct.toString()}% authorized deposit payment (${requiredDeposit.toFixed(2)}) is required before confirmation.`,
            'DEPOSIT_NOT_SATISFIED'
          );
        }
      }
    }

    const saved = await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: BookingStatus.CONFIRMED,
        adminDecisionBy: input.adminUserId,
        adminDecisionAt: new Date(),
      },
      include: bookingInclude,
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: input.data.waiveDeposit ? 'BOOKING_CONFIRMED_DEPOSIT_WAIVED' : 'BOOKING_CONFIRMED',
      entityType: 'bookings',
      entityId: booking.id,
      oldValues: { status: booking.status },
      newValues: {
        status: BookingStatus.CONFIRMED,
        waiveDeposit: input.data.waiveDeposit,
        waiveReason: input.data.waiveReason ?? null,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return { saved, customerUserId: booking.customer.userId };
  });

  await safeDispatchNotifications([
    {
      userId: updated.customerUserId,
      title: `Booking ${updated.saved.bookingNumber} Confirmed`,
      message: 'Your photography booking is now confirmed.',
      type: 'BOOKING',
      relatedEntityType: 'bookings',
      relatedEntityId: updated.saved.id,
      eventKey: `BOOKING_CONFIRMED:${updated.saved.id}`,
    },
  ]);

  if (updated.saved.photographyJob) {
    await notifyActiveJobPhotographer({
      jobId: updated.saved.photographyJob.id,
      title: `Booking ${updated.saved.bookingNumber} Confirmed`,
      message: `Booking ${updated.saved.bookingNumber} for your assigned shoot is confirmed.`,
      type: 'BOOKING',
      relatedEntityType: 'photography_jobs',
      relatedEntityId: updated.saved.photographyJob.id,
      eventKey: `PHOTO_BOOKING_CONFIRMED:${updated.saved.id}`,
    });
  }

  return serializeData(updated.saved);
}

export async function updateBookingStatusByAdmin(input: {
  adminUserId: bigint;
  bookingId: bigint;
  data: AdminUpdateBookingStatusInput;
  ipAddress?: string;
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({ where: { id: input.bookingId } });
    if (!booking) {
      throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
    }

    assertValidBookingTransition(booking.status, input.data.status);

    const saved = await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: input.data.status,
        ...(input.data.notes !== undefined && { rescheduleCancelNotes: input.data.notes }),
      },
      include: bookingInclude,
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'BOOKING_STATUS_UPDATED',
      entityType: 'bookings',
      entityId: booking.id,
      oldValues: { status: booking.status },
      newValues: { status: saved.status, notes: input.data.notes ?? null },
      ipAddress: input.ipAddress,
      tx,
    });

    return saved;
  });

  if (updated.photographyJob) {
    await notifyActiveJobPhotographer({
      jobId: updated.photographyJob.id,
      title: `Booking ${updated.bookingNumber} Schedule Update`,
      message: `Booking ${updated.bookingNumber} status changed to ${updated.status}.${input.data.notes ? ` Note: ${input.data.notes}` : ''}`,
      type: 'BOOKING',
      relatedEntityType: 'photography_jobs',
      relatedEntityId: updated.photographyJob.id,
      eventKey: `PHOTO_BOOKING_STATUS:${updated.id}:${updated.status}:${updated.updatedAt.getTime()}`,
    });
  }

  return serializeData(updated);
}
