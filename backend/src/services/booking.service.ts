import { BookingStatus, BookingType, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { buildTelegramLink } from '../utils/contact';
import { generateReferenceCode } from '../utils/refCode';
import { serializeData } from '../utils/serializer';
import { removePrivateFiles } from '../utils/upload';
import {
  AdminBookingDecisionInput,
  AdminBookingNotesInput,
  AdminConfirmBookingInput,
  AdminProposeDateInput,
  AdminRescheduleBookingInput,
  AdminUpdateBookingStatusInput,
  CreateBookingInput,
  CustomerRespondProposalInput,
  ListBookingsQuery,
} from '../validators/booking.validator';
import { recordAuditLog } from './audit.service';
import { createInvoiceInTx } from './billingPayment.service';
import {
  deleteBookingSubtreesInTx,
  getBookingDeleteSummary,
} from './cascadeDelete.helpers';
import {
  notifyActiveAdmins,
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
    BookingStatus.PARTIALLY_PAID,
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
    BookingStatus.PARTIALLY_PAID,
    BookingStatus.CONFIRMED,
    BookingStatus.CANCELLED,
  ],
  QUOTATION_REJECTED: [BookingStatus.AWAITING_QUOTATION, BookingStatus.QUOTATION_SENT, BookingStatus.CANCELLED],
  AWAITING_CONTRACT: [BookingStatus.AWAITING_PAYMENT, BookingStatus.PARTIALLY_PAID, BookingStatus.CONFIRMED, BookingStatus.CANCELLED],
  AWAITING_PAYMENT: [BookingStatus.PARTIALLY_PAID, BookingStatus.CONFIRMED, BookingStatus.CANCELLED],
  PARTIALLY_PAID: [BookingStatus.CONFIRMED, BookingStatus.CANCELLED],
  CONFIRMED: [BookingStatus.IN_PROGRESS, BookingStatus.COMPLETED, BookingStatus.CANCELLED],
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
    BookingStatus.COMPLETED,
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
    select: {
      id: true,
      userId: true,
      telegramUsername: true,
      address: true,
      preferredContactMethod: true,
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
  statements: {
    orderBy: { issuedAt: 'desc' as const },
  },
  externalDelivery: true,
  photographyJob: true,
};

function enrichBookingTelegram<
  T extends {
    customer?: {
      telegramUsername?: string | null;
      user?: { id: bigint; fullName: string; email: string | null; phone: string | null } | null;
    } | null;
  },
>(booking: T) {
  if (!booking.customer) return booking;
  return {
    ...booking,
    customer: {
      ...booking.customer,
      telegramLink: buildTelegramLink(booking.customer.telegramUsername),
    },
  };
}

function sanitizeBookingForCustomer<
  T extends {
    internalNotes?: string | null;
    quotations?: Array<{ status: string }>;
    contract?: { status: string } | null;
    customer?: {
      telegramUsername?: string | null;
      user?: { id: bigint; fullName: string; email: string | null; phone: string | null } | null;
    } | null;
  },
>(booking: T) {
  const enriched = enrichBookingTelegram(booking);
  return {
    ...enriched,
    internalNotes: undefined,
    ...(Array.isArray(enriched.quotations)
      ? { quotations: enriched.quotations.filter((q) => q.status !== 'DRAFT') }
      : {}),
    ...(enriched.contract && enriched.contract.status === 'DRAFT'
      ? { contract: null }
      : {}),
  };
}

function timeToMinutes(t: Date | string): number {
  if (typeof t === 'string') {
    const [h, m] = t.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  }
  return t.getUTCHours() * 60 + t.getUTCMinutes();
}

async function assertAppointmentSlotAvailable(
  tx: Prisma.TransactionClient,
  input: {
    requestedDate: Date;
    requestedStartTime: Date | null;
    durationMinutes: number;
    excludeBookingId?: bigint;
  }
): Promise<void> {
  const settings = await tx.studioSetting.findFirst({ orderBy: { id: 'asc' } });
  const workingDays = settings?.workingDays ?? [1, 2, 3, 4, 5, 6];
  const dayOfWeek = input.requestedDate.getUTCDay();
  if (!workingDays.includes(dayOfWeek)) {
    throw AppError.badRequest(
      'The studio is closed on the selected day of the week.',
      'STUDIO_CLOSED_DAY'
    );
  }

  const blocked = await tx.studioBlockedDate.findUnique({
    where: { blockedDate: input.requestedDate },
  });
  if (blocked) {
    throw AppError.badRequest(
      `The selected date is unavailable${blocked.reason ? `: ${blocked.reason}` : '.'}`,
      'STUDIO_DATE_BLOCKED'
    );
  }

  const workStartTime = settings?.workStartTime ?? '09:00';
  const workEndTime = settings?.workEndTime ?? '18:00';
  const defaultDuration = settings?.defaultAppointmentDurationMinutes ?? 60;
  const maxConcurrent = settings?.maxConcurrentBookings ?? 1;

  if (input.requestedStartTime) {
    const startMin = timeToMinutes(input.requestedStartTime);
    const endMin = startMin + input.durationMinutes;
    if (startMin < timeToMinutes(workStartTime) || endMin > timeToMinutes(workEndTime)) {
      throw AppError.badRequest(
        `Appointment time must fall within studio working hours (${workStartTime}–${workEndTime}).`,
        'OUTSIDE_WORKING_HOURS'
      );
    }
  }

  const existingCommitted = await tx.booking.findMany({
    where: {
      requestedDate: input.requestedDate,
      ...(input.excludeBookingId && { id: { not: input.excludeBookingId } }),
      status: {
        in: [
          BookingStatus.CONFIRMED,
          BookingStatus.PARTIALLY_PAID,
          BookingStatus.IN_PROGRESS,
        ],
      },
    },
    select: {
      id: true,
      requestedStartTime: true,
      durationMinutes: true,
      service: { select: { durationMinutes: true } },
      package: { select: { durationMinutes: true } },
    },
  });

  if (existingCommitted.length === 0) return;

  if (!input.requestedStartTime) {
    // Un-timed day request only blocks if day already reached max concurrent full-day threshold without free slots
    if (existingCommitted.some((b) => !b.requestedStartTime) && existingCommitted.length >= maxConcurrent) {
      throw AppError.conflict(
        'Selected appointment date conflicts with an existing confirmed booking.',
        'APPOINTMENT_CONFLICT'
      );
    }
    return;
  }

  const targetStart = timeToMinutes(input.requestedStartTime);
  const targetEnd = targetStart + input.durationMinutes;

  const overlaps = existingCommitted.filter((b) => {
    if (!b.requestedStartTime) return true;
    const otherStart = timeToMinutes(b.requestedStartTime);
    const otherDur =
      b.durationMinutes ??
      b.package?.durationMinutes ??
      b.service?.durationMinutes ??
      defaultDuration;
    const otherEnd = otherStart + otherDur;
    return targetStart < otherEnd && otherStart < targetEnd;
  });

  if (overlaps.length >= maxConcurrent) {
    throw AppError.conflict(
      'This appointment date and time conflicts with an existing confirmed studio booking.',
      'APPOINTMENT_CONFLICT'
    );
  }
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

  let pkgDuration: number | null = null;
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
    pkgDuration = pkg.durationMinutes;
  }

  const requestedDateObj = parseDateOnly(input.data.requestedDate);
  const requestedStartObj = parseTimeOnly(input.data.requestedStartTime);
  const initialStatus = input.data.submitImmediately
    ? BookingStatus.PENDING_APPROVAL
    : BookingStatus.DRAFT;

  const created = await prisma.$transaction(async (tx) => {
    const settings = await tx.studioSetting.findFirst({
      orderBy: { id: 'asc' },
      select: { defaultAppointmentDurationMinutes: true },
    });
    const effectiveDuration =
      input.data.durationMinutes ??
      pkgDuration ??
      service.durationMinutes ??
      settings?.defaultAppointmentDurationMinutes ??
      60;

    await assertAppointmentSlotAvailable(tx, {
      requestedDate: requestedDateObj,
      requestedStartTime: requestedStartObj,
      durationMinutes: effectiveDuration,
    });

    const booking = await tx.booking.create({
      data: {
        bookingNumber: generateReferenceCode('BK'),
        customerId,
        serviceId: input.data.serviceId,
        packageId: input.data.packageId ?? null,
        requestedDate: requestedDateObj,
        requestedStartTime: requestedStartObj,
        durationMinutes: effectiveDuration,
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

  return serializeData(sanitizeBookingForCustomer(created));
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

  return serializeData(sanitizeBookingForCustomer(updated));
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

  return serializeData(sanitizeBookingForCustomer(updated));
}

export async function listAdminBookings(query: ListBookingsQuery) {
  const searchTerm = query.search?.trim();
  const where: Prisma.BookingWhereInput = {
    ...(query.status && { status: query.status }),
    ...(query.bookingType && { bookingType: query.bookingType }),
    ...(query.date && { requestedDate: parseDateOnly(query.date) }),
    ...((query.fromDate || query.toDate) && {
      requestedDate: {
        ...(query.fromDate && { gte: parseDateOnly(query.fromDate) }),
        ...(query.toDate && { lte: parseDateOnly(query.toDate) }),
      },
    }),
    ...(searchTerm && {
      OR: [
        { bookingNumber: { contains: searchTerm, mode: 'insensitive' } },
        { location: { contains: searchTerm, mode: 'insensitive' } },
        { customer: { telegramUsername: { contains: searchTerm.replace(/^@+/, ''), mode: 'insensitive' } } },
        { customer: { user: { fullName: { contains: searchTerm, mode: 'insensitive' } } } },
        { customer: { user: { phone: { contains: searchTerm, mode: 'insensitive' } } } },
      ],
    }),
  };

  const skip = (query.page - 1) * query.pageSize;
  const [items, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      include: bookingInclude,
      orderBy: [{ requestedDate: 'desc' }, { createdAt: 'desc' }],
      skip,
      take: query.pageSize,
    }),
    prisma.booking.count({ where }),
  ]);

  return serializeData({
    items: items.map((item) => enrichBookingTelegram(item)),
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
  return serializeData(enrichBookingTelegram(booking));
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
        service: true,
        package: true,
        quotations: true,
        contract: true,
        invoices: true,
      },
    });
    if (!booking) {
      throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
    }

    assertValidBookingTransition(booking.status, BookingStatus.CONFIRMED);

    const settings = await tx.studioSetting.findFirst({ orderBy: { id: 'asc' } });
    const confirmDuration =
      booking.durationMinutes ??
      booking.package?.durationMinutes ??
      booking.service.durationMinutes ??
      settings?.defaultAppointmentDurationMinutes ??
      60;
    await assertAppointmentSlotAvailable(tx, {
      requestedDate: booking.requestedDate,
      requestedStartTime: booking.requestedStartTime,
      durationMinutes: confirmDuration,
      excludeBookingId: booking.id,
    });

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

  return serializeData(enrichBookingTelegram(updated.saved));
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

  if (updated.customer?.user?.id) {
    await safeDispatchNotifications([
      {
        userId: updated.customer.user.id,
        title: `Booking ${updated.bookingNumber} Status Update`,
        message: `Your booking status is now ${updated.status.replace(/_/g, ' ')}.`,
        type: 'BOOKING',
        relatedEntityType: 'bookings',
        relatedEntityId: updated.id,
        eventKey: `BOOKING_STATUS:${updated.id}:${updated.status}:${updated.updatedAt.getTime()}`,
      },
    ]);
  }

  return serializeData(enrichBookingTelegram(updated));
}

export async function proposeBookingDateByAdmin(input: {
  adminUserId: bigint;
  bookingId: bigint;
  data: AdminProposeDateInput;
  ipAddress?: string;
}) {
  const proposedDateObj = parseDateOnly(input.data.proposedDate);
  const proposedTimeObj = parseTimeOnly(input.data.proposedStartTime);

  const updated = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      include: { customer: true, service: true, package: true },
    });
    if (!booking) {
      throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
    }

    const settings = await tx.studioSetting.findFirst({ orderBy: { id: 'asc' } });
    const dur =
      input.data.durationMinutes ??
      booking.durationMinutes ??
      booking.package?.durationMinutes ??
      booking.service.durationMinutes ??
      settings?.defaultAppointmentDurationMinutes ??
      60;

    await assertAppointmentSlotAvailable(tx, {
      requestedDate: proposedDateObj,
      requestedStartTime: proposedTimeObj,
      durationMinutes: dur,
      excludeBookingId: booking.id,
    });

    const nextStatus =
      booking.status === BookingStatus.PENDING_APPROVAL
        ? BookingStatus.CHANGES_REQUESTED
        : booking.status;

    const saved = await tx.booking.update({
      where: { id: booking.id },
      data: {
        proposedDate: proposedDateObj,
        proposedStartTime: proposedTimeObj,
        proposalNotes: input.data.proposalNotes ?? null,
        proposedBy: input.adminUserId,
        proposedAt: new Date(),
        durationMinutes: dur,
        status: nextStatus,
      },
      include: bookingInclude,
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'BOOKING_ALTERNATIVE_DATE_PROPOSED',
      entityType: 'bookings',
      entityId: booking.id,
      oldValues: {
        requestedDate: booking.requestedDate.toISOString().slice(0, 10),
        status: booking.status,
      },
      newValues: {
        proposedDate: input.data.proposedDate,
        proposedStartTime: input.data.proposedStartTime ?? null,
        proposalNotes: input.data.proposalNotes ?? null,
        status: nextStatus,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return { saved, customerUserId: booking.customer.userId };
  });

  await safeDispatchNotifications([
    {
      userId: updated.customerUserId,
      title: `Alternative Date Proposed: ${updated.saved.bookingNumber}`,
      message: `Studio Admin proposed ${input.data.proposedDate}${
        input.data.proposedStartTime ? ` at ${input.data.proposedStartTime}` : ''
      } for your booking. Please review and accept or decline in My Bookings.`,
      type: 'BOOKING',
      relatedEntityType: 'bookings',
      relatedEntityId: updated.saved.id,
      eventKey: `BOOKING_PROPOSED_DATE:${updated.saved.id}:${Date.now()}`,
    },
  ]);

  return serializeData(enrichBookingTelegram(updated.saved));
}

export async function respondToProposedDateByCustomer(input: {
  userId: bigint;
  bookingId: bigint;
  data: CustomerRespondProposalInput;
  ipAddress?: string;
}) {
  const customerId = await requireCustomerProfileId(input.userId);

  const updated = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      include: { service: true, package: true },
    });
    if (!booking) {
      throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
    }
    if (booking.customerId !== customerId) {
      throw AppError.forbidden('You do not have access to this booking.', 'FORBIDDEN');
    }
    if (!booking.proposedDate) {
      throw AppError.badRequest(
        'There is no pending alternative date proposal for this booking.',
        'NO_DATE_PROPOSAL'
      );
    }

    const isAccept = input.data.decision === 'ACCEPT';
    const settings = await tx.studioSetting.findFirst({ orderBy: { id: 'asc' } });
    const dur =
      booking.durationMinutes ??
      booking.package?.durationMinutes ??
      booking.service.durationMinutes ??
      settings?.defaultAppointmentDurationMinutes ??
      60;

    if (isAccept) {
      await assertAppointmentSlotAvailable(tx, {
        requestedDate: booking.proposedDate,
        requestedStartTime: booking.proposedStartTime,
        durationMinutes: dur,
        excludeBookingId: booking.id,
      });
    }

    const nextStatus =
      isAccept && booking.status === BookingStatus.CHANGES_REQUESTED
        ? BookingStatus.PENDING_APPROVAL
        : booking.status;

    const saved = await tx.booking.update({
      where: { id: booking.id },
      data: {
        ...(isAccept && {
          requestedDate: booking.proposedDate,
          requestedStartTime: booking.proposedStartTime,
        }),
        proposedDate: null,
        proposedStartTime: null,
        proposalNotes: null,
        proposedBy: null,
        proposedAt: null,
        status: nextStatus,
        ...(input.data.notes && { rescheduleCancelNotes: input.data.notes }),
      },
      include: bookingInclude,
    });

    await recordAuditLog({
      userId: input.userId,
      action: isAccept ? 'BOOKING_PROPOSAL_ACCEPTED' : 'BOOKING_PROPOSAL_DECLINED',
      entityType: 'bookings',
      entityId: booking.id,
      oldValues: {
        requestedDate: booking.requestedDate.toISOString().slice(0, 10),
        proposedDate: booking.proposedDate.toISOString().slice(0, 10),
      },
      newValues: {
        decision: input.data.decision,
        requestedDate: saved.requestedDate.toISOString().slice(0, 10),
        status: saved.status,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return saved;
  });

  await notifyActiveAdmins({
    title: `Customer ${input.data.decision === 'ACCEPT' ? 'Accepted' : 'Declined'} Date Proposal`,
    message: `Customer ${input.data.decision === 'ACCEPT' ? 'accepted' : 'declined'} the proposed appointment date for booking ${updated.bookingNumber}.`,
    type: 'BOOKING',
    relatedEntityType: 'bookings',
    relatedEntityId: updated.id,
    eventKey: `ADMIN_PROPOSAL_RESP:${updated.id}:${Date.now()}`,
  });

  return serializeData(sanitizeBookingForCustomer(updated));
}

export async function rescheduleBookingByAdmin(input: {
  adminUserId: bigint;
  bookingId: bigint;
  data: AdminRescheduleBookingInput;
  ipAddress?: string;
}) {
  const newDate = parseDateOnly(input.data.requestedDate);
  const newTime = parseTimeOnly(input.data.requestedStartTime);

  const updated = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      include: { customer: true, service: true, package: true },
    });
    if (!booking) {
      throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
    }
    if (booking.status === BookingStatus.CANCELLED || booking.status === BookingStatus.REJECTED) {
      throw AppError.badRequest(
        'Cannot reschedule a cancelled or rejected booking.',
        'INVALID_STATUS_TRANSITION'
      );
    }

    const settings = await tx.studioSetting.findFirst({ orderBy: { id: 'asc' } });
    const dur =
      input.data.durationMinutes ??
      booking.durationMinutes ??
      booking.package?.durationMinutes ??
      booking.service.durationMinutes ??
      settings?.defaultAppointmentDurationMinutes ??
      60;

    await assertAppointmentSlotAvailable(tx, {
      requestedDate: newDate,
      requestedStartTime: newTime,
      durationMinutes: dur,
      excludeBookingId: booking.id,
    });

    const saved = await tx.booking.update({
      where: { id: booking.id },
      data: {
        requestedDate: newDate,
        requestedStartTime: newTime,
        durationMinutes: dur,
        proposedDate: null,
        proposedStartTime: null,
        proposalNotes: null,
        ...(input.data.notes !== undefined && { rescheduleCancelNotes: input.data.notes }),
      },
      include: bookingInclude,
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'BOOKING_RESCHEDULED',
      entityType: 'bookings',
      entityId: booking.id,
      oldValues: {
        requestedDate: booking.requestedDate.toISOString().slice(0, 10),
        requestedStartTime: booking.requestedStartTime
          ? booking.requestedStartTime.toISOString().slice(11, 16)
          : null,
      },
      newValues: {
        requestedDate: input.data.requestedDate,
        requestedStartTime: input.data.requestedStartTime ?? null,
        notes: input.data.notes ?? null,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return { saved, customerUserId: booking.customer.userId };
  });

  await safeDispatchNotifications([
    {
      userId: updated.customerUserId,
      title: `Appointment Rescheduled: ${updated.saved.bookingNumber}`,
      message: `Your appointment has been updated to ${input.data.requestedDate}${
        input.data.requestedStartTime ? ` at ${input.data.requestedStartTime}` : ''
      }.`,
      type: 'BOOKING',
      relatedEntityType: 'bookings',
      relatedEntityId: updated.saved.id,
      eventKey: `BOOKING_RESCHEDULED:${updated.saved.id}:${Date.now()}`,
    },
  ]);

  return serializeData(enrichBookingTelegram(updated.saved));
}

export async function updateBookingInternalNotesByAdmin(input: {
  adminUserId: bigint;
  bookingId: bigint;
  data: AdminBookingNotesInput;
  ipAddress?: string;
}) {
  const existing = await prisma.booking.findUnique({ where: { id: input.bookingId } });
  if (!existing) {
    throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
  }

  const saved = await prisma.$transaction(async (tx) => {
    const updated = await tx.booking.update({
      where: { id: input.bookingId },
      data: { internalNotes: input.data.internalNotes },
      include: bookingInclude,
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'BOOKING_INTERNAL_NOTES_UPDATED',
      entityType: 'bookings',
      entityId: input.bookingId,
      oldValues: { internalNotes: existing.internalNotes },
      newValues: { internalNotes: input.data.internalNotes },
      ipAddress: input.ipAddress,
      tx,
    });

    return updated;
  });

  return serializeData(enrichBookingTelegram(saved));
}

export async function listAppointmentsCalendarByAdmin(query: {
  fromDate: string;
  toDate: string;
}) {
  const start = parseDateOnly(query.fromDate);
  const end = parseDateOnly(query.toDate);

  const [bookings, blockedDates, settings] = await Promise.all([
    prisma.booking.findMany({
      where: {
        requestedDate: { gte: start, lte: end },
        status: { notIn: [BookingStatus.DRAFT, BookingStatus.REJECTED, BookingStatus.CANCELLED] },
      },
      include: bookingInclude,
      orderBy: [{ requestedDate: 'asc' }, { requestedStartTime: 'asc' }],
    }),
    prisma.studioBlockedDate.findMany({
      where: { blockedDate: { gte: start, lte: end } },
      orderBy: { blockedDate: 'asc' },
    }),
    prisma.studioSetting.findFirst({ orderBy: { id: 'asc' } }),
  ]);

  return serializeData({
    fromDate: query.fromDate,
    toDate: query.toDate,
    settings: {
      workingDays: settings?.workingDays ?? [1, 2, 3, 4, 5, 6],
      workStartTime: settings?.workStartTime ?? '09:00',
      workEndTime: settings?.workEndTime ?? '18:00',
      defaultAppointmentDurationMinutes: settings?.defaultAppointmentDurationMinutes ?? 60,
      maxConcurrentBookings: settings?.maxConcurrentBookings ?? 1,
    },
    blockedDates,
    appointments: bookings.map((b) => enrichBookingTelegram(b)),
  });
}

export { getBookingDeleteSummary };

export async function deleteBookingByAdmin(input: {
  adminUserId: bigint;
  bookingId: bigint;
  ipAddress?: string;
}) {
  const deleted = await prisma.$transaction(async (tx) => {
    const existing = await tx.booking.findUnique({
      where: { id: input.bookingId },
      include: {
        customer: { include: { user: { select: { fullName: true, phone: true } } } },
      },
    });

    if (!existing) {
      throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
    }

    const { counts, filePaths } = await deleteBookingSubtreesInTx(tx, [existing.id]);

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'BOOKING_DELETED',
      entityType: 'bookings',
      entityId: existing.id,
      oldValues: {
        bookingNumber: existing.bookingNumber,
        status: existing.status,
        bookingType: existing.bookingType,
        requestedDate: existing.requestedDate.toISOString().slice(0, 10),
        customerName: existing.customer.user.fullName,
        customerPhone: existing.customer.user.phone,
        deletionType: 'CASCADING_PERMANENT_DELETE',
        deletedCounts: counts,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return {
      deletedBookingId: existing.id,
      bookingNumber: existing.bookingNumber,
      deletedCounts: counts,
      filePaths,
    };
  });

  if (deleted.filePaths.length > 0) {
    await removePrivateFiles(deleted.filePaths, {
      context: `delete-booking:${deleted.deletedBookingId.toString()}`,
    });
  }

  return serializeData({
    deletedBookingId: deleted.deletedBookingId,
    bookingNumber: deleted.bookingNumber,
    deletedCounts: deleted.deletedCounts,
  });
}

export async function deleteAppointmentByAdmin(input: {
  adminUserId: bigint;
  bookingId: bigint;
  ipAddress?: string;
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.booking.findUnique({
      where: { id: input.bookingId },
    });
    if (!existing) {
      throw AppError.notFound('Appointment booking not found.', 'BOOKING_NOT_FOUND');
    }

    const saved = await tx.booking.update({
      where: { id: existing.id },
      data: {
        requestedStartTime: null,
        durationMinutes: null,
        proposedDate: null,
        proposedStartTime: null,
        proposedBy: null,
        proposedAt: null,
        proposalNotes: null,
        status: BookingStatus.CANCELLED,
        rescheduleCancelNotes: 'Appointment removed from calendar by Admin.',
      },
      include: bookingInclude,
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'APPOINTMENT_DELETED',
      entityType: 'bookings',
      entityId: existing.id,
      oldValues: {
        bookingNumber: existing.bookingNumber,
        status: existing.status,
        requestedDate: existing.requestedDate.toISOString().slice(0, 10),
        requestedStartTime: existing.requestedStartTime?.toISOString() ?? null,
      },
      newValues: {
        status: BookingStatus.CANCELLED,
        requestedStartTime: null,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return saved;
  });

  return serializeData(enrichBookingTelegram(updated));
}
