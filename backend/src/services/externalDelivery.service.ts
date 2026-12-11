import {
  BookingStatus,
  DeliveryChannel,
  ExternalDeliveryStatus,
  InvoiceStatus,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { buildTelegramLink } from '../utils/contact';
import { serializeData } from '../utils/serializer';
import {
  CustomerDeliveryActionInput,
  ListDeliveriesQuery,
  MarkBookingDeliveredInput,
  UpsertExternalDeliveryInput,
} from '../validators/statementDelivery.validator';
import { recordAuditLog } from './audit.service';
import {
  notifyActiveAdmins,
  requireCustomerProfileId,
  safeDispatchNotifications,
} from './domainHelpers';

const deliveryInclude = {
  booking: {
    select: {
      id: true,
      bookingNumber: true,
      requestedDate: true,
      requestedStartTime: true,
      location: true,
      status: true,
      bookingType: true,
      service: { select: { id: true, name: true } },
      package: { select: { id: true, name: true } },
      customer: {
        select: {
          id: true,
          userId: true,
          telegramUsername: true,
          user: { select: { id: true, fullName: true, phone: true, email: true } },
        },
      },
    },
  },
  customer: {
    select: {
      id: true,
      userId: true,
      telegramUsername: true,
      user: { select: { id: true, fullName: true, phone: true, email: true } },
    },
  },
  recordedByUser: { select: { id: true, fullName: true } },
};

function enrichDelivery(d: any) {
  if (!d) return d;
  const enrichedCustomer = d.customer
    ? {
        ...d.customer,
        telegramLink: buildTelegramLink(d.customer.telegramUsername),
      }
    : d.customer;

  const enrichedBooking = d.booking?.customer
    ? {
        ...d.booking,
        customer: {
          ...d.booking.customer,
          telegramLink: buildTelegramLink(d.booking.customer.telegramUsername),
        },
      }
    : d.booking;

  return {
    ...d,
    customer: enrichedCustomer,
    booking: enrichedBooking,
  };
}

export async function listAdminDeliveries(query: ListDeliveriesQuery) {
  const searchTerm = query.search?.trim();
  const where: Prisma.ExternalDeliveryWhereInput = {
    ...(query.status && { status: query.status }),
    ...(query.channel && { channel: query.channel }),
    ...(searchTerm && {
      OR: [
        { booking: { bookingNumber: { contains: searchTerm, mode: 'insensitive' } } },
        { customer: { telegramUsername: { contains: searchTerm.replace(/^@+/, ''), mode: 'insensitive' } } },
        { customer: { user: { fullName: { contains: searchTerm, mode: 'insensitive' } } } },
        { customer: { user: { phone: { contains: searchTerm, mode: 'insensitive' } } } },
      ],
    }),
  };

  const skip = (query.page - 1) * query.pageSize;
  const [items, total] = await Promise.all([
    prisma.externalDelivery.findMany({
      where,
      include: deliveryInclude,
      orderBy: { updatedAt: 'desc' },
      skip,
      take: query.pageSize,
    }),
    prisma.externalDelivery.count({ where }),
  ]);

  return serializeData({
    items: items.map(enrichDelivery),
    pagination: {
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.ceil(total / query.pageSize) || 1,
    },
  });
}

export async function upsertExternalDeliveryByAdmin(input: {
  adminUserId: bigint;
  bookingId: bigint;
  data: UpsertExternalDeliveryInput;
  ipAddress?: string;
}) {
  const result = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      include: {
        customer: { include: { user: true } },
        externalDelivery: true,
      },
    });
    if (!booking) {
      throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
    }

    if (
      booking.status === BookingStatus.REJECTED ||
      booking.status === BookingStatus.CANCELLED
    ) {
      throw AppError.badRequest(
        'Cannot record photograph delivery for a cancelled or rejected booking.',
        'INVALID_BOOKING_STATE'
      );
    }

    const now = new Date();
    const isSentOrDelivered =
      input.data.status === ExternalDeliveryStatus.SENT ||
      input.data.status === ExternalDeliveryStatus.DELIVERED ||
      input.data.status === ExternalDeliveryStatus.CUSTOMER_CONFIRMED;
    const resolvedDeliveredAt =
      input.data.deliveredAt !== undefined
        ? input.data.deliveredAt
          ? new Date(input.data.deliveredAt)
          : null
        : isSentOrDelivered
          ? booking.externalDelivery?.deliveredAt ?? now
          : booking.externalDelivery?.deliveredAt ?? null;

    const delivery = await tx.externalDelivery.upsert({
      where: { bookingId: booking.id },
      create: {
        bookingId: booking.id,
        customerId: booking.customerId,
        channel: input.data.channel,
        status: input.data.status,
        deliveredAt: resolvedDeliveredAt,
        deliveryNotes: input.data.deliveryNotes ?? null,
        failureReason: input.data.failureReason ?? null,
        customerConfirmedAt:
          input.data.status === ExternalDeliveryStatus.CUSTOMER_CONFIRMED ? now : null,
        recordedBy: input.adminUserId,
      },
      update: {
        channel: input.data.channel,
        status: input.data.status,
        deliveredAt: resolvedDeliveredAt,
        ...(input.data.deliveryNotes !== undefined && {
          deliveryNotes: input.data.deliveryNotes,
        }),
        ...(input.data.failureReason !== undefined && {
          failureReason: input.data.failureReason,
        }),
        ...(input.data.status === ExternalDeliveryStatus.CUSTOMER_CONFIRMED && {
          customerConfirmedAt: booking.externalDelivery?.customerConfirmedAt ?? now,
        }),
        ...(input.data.status !== ExternalDeliveryStatus.FAILED &&
          input.data.failureReason === undefined && { failureReason: null }),
        recordedBy: input.adminUserId,
      },
      include: deliveryInclude,
    });

    if (
      (input.data.status === ExternalDeliveryStatus.CUSTOMER_CONFIRMED ||
        input.data.status === ExternalDeliveryStatus.DELIVERED) &&
      booking.status === BookingStatus.CONFIRMED
    ) {
      await tx.booking.update({
        where: { id: booking.id },
        data: { status: BookingStatus.COMPLETED },
      });
    }

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'EXTERNAL_DELIVERY_RECORDED',
      entityType: 'external_deliveries',
      entityId: delivery.id,
      oldValues: booking.externalDelivery
        ? {
            channel: booking.externalDelivery.channel,
            status: booking.externalDelivery.status,
          }
        : undefined,
      newValues: {
        bookingId: booking.id,
        channel: delivery.channel,
        status: delivery.status,
        deliveredAt: delivery.deliveredAt?.toISOString() ?? null,
        failureReason: delivery.failureReason ?? null,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return {
      delivery,
      customerUserId: booking.customer.userId,
      bookingNumber: booking.bookingNumber,
    };
  });

  const channelLabel = result.delivery.channel;
  const statusMessages: Partial<Record<ExternalDeliveryStatus, string>> = {
    READY: `Your photographs for booking ${result.bookingNumber} are ready for external delivery via ${channelLabel}.`,
    DELIVERED:
      result.delivery.channel === DeliveryChannel.TELEGRAM
        ? 'Your photographs have been delivered! The Deva Photography Studio team has sent your photographs through Telegram. Thank you for choosing us.'
        : `Your photographs have been delivered via ${channelLabel}! Thank you for choosing Deva Photography Studio.`,
    SENT: `Your completed photographs for booking ${result.bookingNumber} were sent via ${channelLabel}. Please confirm receipt in My Delivery Status.`,
    RETRYING: `We are retrying photograph delivery for booking ${result.bookingNumber} via ${channelLabel}.`,
    FAILED: `Photograph delivery for booking ${result.bookingNumber} encountered an issue. Please contact the studio or check your Telegram handle.`,
  };

  const msg = statusMessages[result.delivery.status];
  if (msg) {
    await safeDispatchNotifications([
      {
        userId: result.customerUserId,
        title: `Photograph Delivery Update: ${result.bookingNumber}`,
        message: msg,
        type: 'DELIVERY',
        relatedEntityType: 'external_deliveries',
        relatedEntityId: result.delivery.id,
        eventKey: `EXT_DELIVERY:${result.delivery.id}:${result.delivery.status}:${Date.now()}`,
      },
    ]);
  }

  return serializeData(enrichDelivery(result.delivery));
}

export async function listCustomerDeliveries(userId: bigint) {
  const customerId = await requireCustomerProfileId(userId);
  const items = await prisma.externalDelivery.findMany({
    where: { customerId },
    include: deliveryInclude,
    orderBy: { updatedAt: 'desc' },
  });
  return serializeData(items.map(enrichDelivery));
}

export async function confirmCustomerDelivery(input: {
  userId: bigint;
  deliveryId: bigint;
  data: CustomerDeliveryActionInput;
  ipAddress?: string;
}) {
  const customerId = await requireCustomerProfileId(input.userId);

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.externalDelivery.findUnique({
      where: { id: input.deliveryId },
      include: { booking: true },
    });
    if (!existing) {
      throw AppError.notFound('Delivery record not found.', 'DELIVERY_NOT_FOUND');
    }
    if (existing.customerId !== customerId) {
      throw AppError.forbidden('You do not have access to this delivery record.', 'FORBIDDEN');
    }
    if (
      existing.status !== ExternalDeliveryStatus.DELIVERED &&
      existing.status !== ExternalDeliveryStatus.SENT &&
      existing.status !== ExternalDeliveryStatus.READY
    ) {
      throw AppError.badRequest(
        'Delivery can only be confirmed when photographs are marked READY, SENT, or DELIVERED.',
        'INVALID_DELIVERY_STATUS'
      );
    }

    const now = new Date();
    const saved = await tx.externalDelivery.update({
      where: { id: existing.id },
      data: {
        status: ExternalDeliveryStatus.CUSTOMER_CONFIRMED,
        customerConfirmedAt: now,
        customerFeedbackNotes: input.data.notes ?? existing.customerFeedbackNotes ?? null,
        failureReason: null,
      },
      include: deliveryInclude,
    });

    if (existing.booking.status === BookingStatus.CONFIRMED) {
      await tx.booking.update({
        where: { id: existing.bookingId },
        data: { status: BookingStatus.COMPLETED },
      });
    }

    await recordAuditLog({
      userId: input.userId,
      action: 'CUSTOMER_DELIVERY_CONFIRMED',
      entityType: 'external_deliveries',
      entityId: saved.id,
      oldValues: { status: existing.status },
      newValues: {
        status: ExternalDeliveryStatus.CUSTOMER_CONFIRMED,
        notes: input.data.notes ?? null,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return saved;
  });

  await notifyActiveAdmins({
    title: `Customer Confirmed Delivery: ${result.booking.bookingNumber}`,
    message: `Customer confirmed receiving photographs via ${result.channel} for booking ${result.booking.bookingNumber}.`,
    type: 'DELIVERY',
    relatedEntityType: 'external_deliveries',
    relatedEntityId: result.id,
    eventKey: `ADMIN_DELIVERY_CONFIRMED:${result.id}:${Date.now()}`,
  });

  return serializeData(enrichDelivery(result));
}

export async function reportDeliveryNotReceived(input: {
  userId: bigint;
  deliveryId: bigint;
  data: CustomerDeliveryActionInput;
  ipAddress?: string;
}) {
  const customerId = await requireCustomerProfileId(input.userId);

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.externalDelivery.findUnique({
      where: { id: input.deliveryId },
      include: { booking: true },
    });
    if (!existing) {
      throw AppError.notFound('Delivery record not found.', 'DELIVERY_NOT_FOUND');
    }
    if (existing.customerId !== customerId) {
      throw AppError.forbidden('You do not have access to this delivery record.', 'FORBIDDEN');
    }

    const issueNote = input.data.notes?.trim() || 'Customer reported photographs were not received.';
    const saved = await tx.externalDelivery.update({
      where: { id: existing.id },
      data: {
        status: ExternalDeliveryStatus.FAILED,
        failureReason: issueNote,
        customerFeedbackNotes: issueNote,
      },
      include: deliveryInclude,
    });

    await recordAuditLog({
      userId: input.userId,
      action: 'CUSTOMER_DELIVERY_NOT_RECEIVED',
      entityType: 'external_deliveries',
      entityId: saved.id,
      oldValues: { status: existing.status },
      newValues: { status: ExternalDeliveryStatus.FAILED, reason: issueNote },
      ipAddress: input.ipAddress,
      tx,
    });

    return saved;
  });

  await notifyActiveAdmins({
    title: `Delivery Issue Reported: ${result.booking.bookingNumber}`,
    message: `Customer reported photographs not received for booking ${result.booking.bookingNumber} (${result.channel}): ${result.failureReason}`,
    type: 'DELIVERY',
    relatedEntityType: 'external_deliveries',
    relatedEntityId: result.id,
    eventKey: `ADMIN_DELIVERY_ISSUE:${result.id}:${Date.now()}`,
  });

  return serializeData(enrichDelivery(result));
}

export async function deleteExternalDeliveryByAdmin(input: {
  adminUserId: bigint;
  deliveryId: bigint;
  ipAddress?: string;
}) {
  const deleted = await prisma.$transaction(async (tx) => {
    const existing = await tx.externalDelivery.findUnique({
      where: { id: input.deliveryId },
      include: { booking: { select: { id: true, bookingNumber: true } } },
    });
    if (!existing) {
      throw AppError.notFound('Delivery record not found.', 'DELIVERY_NOT_FOUND');
    }

    await tx.externalDelivery.delete({ where: { id: existing.id } });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'EXTERNAL_DELIVERY_DELETED',
      entityType: 'external_deliveries',
      entityId: existing.id,
      oldValues: {
        bookingId: existing.bookingId,
        bookingNumber: existing.booking.bookingNumber,
        channel: existing.channel,
        status: existing.status,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return {
      deletedDeliveryId: existing.id,
      bookingNumber: existing.booking.bookingNumber,
    };
  });

  return serializeData(deleted);
}

export async function markBookingDeliveredByAdmin(input: {
  adminUserId: bigint;
  bookingId: bigint;
  data: MarkBookingDeliveredInput;
  ipAddress?: string;
}) {
  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "bookings" WHERE id = ${input.bookingId} FOR UPDATE`;

    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      include: {
        customer: { include: { user: true } },
        externalDelivery: true,
        invoices: {
          where: { status: { not: InvoiceStatus.VOID } },
          include: { payments: true },
        },
      },
    });
    if (!booking) {
      throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
    }

    if (
      booking.status === BookingStatus.REJECTED ||
      booking.status === BookingStatus.CANCELLED
    ) {
      throw AppError.badRequest(
        'Cannot mark photograph delivery for a cancelled or rejected booking.',
        'INVALID_BOOKING_STATE'
      );
    }

    if (booking.invoices.length === 0) {
      throw AppError.badRequest(
        'An issued invoice with satisfied payment is required before marking photographs as delivered.',
        'PAYMENT_NOT_SATISFIED'
      );
    }

    const totalInvoiced = booking.invoices
      .reduce((sum, inv) => sum.plus(inv.totalAmount), new Prisma.Decimal(0))
      .toDecimalPlaces(2);
    const totalApprovedPaid = booking.invoices
      .reduce((sum, inv) => {
        const invPaid = inv.payments.reduce(
          (pSum, p) => (p.status === PaymentStatus.APPROVED ? pSum.plus(p.amount) : pSum),
          new Prisma.Decimal(0)
        );
        return sum.plus(invPaid);
      }, new Prisma.Decimal(0))
      .toDecimalPlaces(2);

    const remainingDue = Prisma.Decimal.max(
      new Prisma.Decimal(0),
      totalInvoiced.minus(totalApprovedPaid)
    );

    const settings = await tx.studioSetting.findFirst({ orderBy: { id: 'asc' } });
    const depositPct = settings?.depositPercentage ?? new Prisma.Decimal('30.00');
    const depositRequired = totalInvoiced.mul(depositPct).div(100).toDecimalPlaces(2);
    const depositConfirmed =
      booking.status === BookingStatus.CONFIRMED &&
      (depositPct.lte(0) || totalApprovedPaid.gte(depositRequired));

    if (remainingDue.gt(0) && !depositConfirmed) {
      throw AppError.badRequest(
        `Customer payment requirements must be satisfied before delivery (remaining balance: ${remainingDue.toFixed(2)}).`,
        'PAYMENT_NOT_SATISFIED'
      );
    }

    const now = new Date();
    const delivery = await tx.externalDelivery.upsert({
      where: { bookingId: booking.id },
      create: {
        bookingId: booking.id,
        customerId: booking.customerId,
        channel: input.data.channel ?? DeliveryChannel.TELEGRAM,
        status: ExternalDeliveryStatus.DELIVERED,
        deliveredAt: now,
        deliveryNotes: input.data.deliveryNotes ?? null,
        failureReason: null,
        recordedBy: input.adminUserId,
      },
      update: {
        channel: input.data.channel ?? DeliveryChannel.TELEGRAM,
        status: ExternalDeliveryStatus.DELIVERED,
        deliveredAt: now,
        ...(input.data.deliveryNotes !== undefined && {
          deliveryNotes: input.data.deliveryNotes,
        }),
        failureReason: null,
        recordedBy: input.adminUserId,
      },
      include: deliveryInclude,
    });

    if (booking.status !== BookingStatus.COMPLETED) {
      await tx.booking.update({
        where: { id: booking.id },
        data: { status: BookingStatus.COMPLETED },
      });
    }

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'BOOKING_MARKED_DELIVERED',
      entityType: 'external_deliveries',
      entityId: delivery.id,
      oldValues: booking.externalDelivery
        ? {
            status: booking.externalDelivery.status,
            deliveredAt: booking.externalDelivery.deliveredAt?.toISOString() ?? null,
          }
        : undefined,
      newValues: {
        bookingId: booking.id,
        bookingNumber: booking.bookingNumber,
        channel: delivery.channel,
        status: delivery.status,
        deliveredAt: now.toISOString(),
        recordedByAdminId: input.adminUserId,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return {
      delivery,
      customerUserId: booking.customer.userId,
      bookingNumber: booking.bookingNumber,
    };
  });

  await safeDispatchNotifications([
    {
      userId: result.customerUserId,
      title: `Photographs Delivered (${result.bookingNumber})`,
      message:
        'Your photographs have been delivered! The Deva Photography Studio team has sent your photographs through Telegram. Thank you for choosing us.',
      type: 'DELIVERY',
      relatedEntityType: 'external_deliveries',
      relatedEntityId: result.delivery.id,
      eventKey: `EXT_DELIVERY_DELIVERED:${result.delivery.id}:${result.delivery.deliveredAt?.getTime() ?? Date.now()}`,
    },
  ]);

  return serializeData(enrichDelivery(result.delivery));
}
