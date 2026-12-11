import {
  BookingStatus,
  BookingType,
  ContractStatus,
  Prisma,
  QuotationStatus,
  UserRole,
} from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { generateReferenceCode } from '../utils/refCode';
import { serializeData } from '../utils/serializer';
import {
  CreateQuotationInput,
  ListAdminQuotationsQuery,
  RespondContractInput,
  RespondQuotationInput,
  UpsertContractInput,
} from '../validators/quotationContract.validator';
import { recordAuditLog } from './audit.service';
import { createInvoiceInTx } from './billingPayment.service';
import {
  notifyActiveAdmins,
  requireCustomerProfileId,
  safeDispatchNotifications,
} from './domainHelpers';

export async function createQuotation(input: {
  adminUserId: bigint;
  bookingId: bigint;
  data: CreateQuotationInput;
  ipAddress?: string;
}) {
  const created = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      include: { customer: true },
    });
    if (!booking) {
      throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
    }

    const settings = await tx.studioSetting.findFirst({ orderBy: { id: 'asc' } });
    const currencyCode = settings?.currencyCode ?? 'ETB';

    const computedItems = input.data.items.map((item) => {
      const qty = new Prisma.Decimal(item.quantity.toFixed(2));
      const unit = new Prisma.Decimal(item.unitPrice.toFixed(2));
      const lineTotal = qty.mul(unit).toDecimalPlaces(2);
      return {
        description: item.description,
        quantity: qty,
        unitPrice: unit,
        lineTotal,
      };
    });

    const subtotal = computedItems
      .reduce((acc, it) => acc.plus(it.lineTotal), new Prisma.Decimal(0))
      .toDecimalPlaces(2);
    const discountAmount = new Prisma.Decimal(input.data.discountAmount.toFixed(2));
    const taxAmount = new Prisma.Decimal(input.data.taxAmount.toFixed(2));
    const totalAmount = subtotal.minus(discountAmount).plus(taxAmount).toDecimalPlaces(2);

    if (totalAmount.lt(0)) {
      throw AppError.badRequest(
        'Discount cannot exceed quotation subtotal plus tax.',
        'INVALID_QUOTATION_TOTAL'
      );
    }

    const latest = await tx.quotation.findFirst({
      where: { bookingId: booking.id },
      orderBy: { versionNumber: 'desc' },
      select: { versionNumber: true },
    });
    const nextVersion = (latest?.versionNumber ?? 0) + 1;

    if (input.data.sendImmediately) {
      await tx.quotation.updateMany({
        where: { bookingId: booking.id, status: QuotationStatus.SENT },
        data: { status: QuotationStatus.SUPERSEDED },
      });
    }

    const status = input.data.sendImmediately
      ? QuotationStatus.SENT
      : QuotationStatus.DRAFT;

    const quotation = await tx.quotation.create({
      data: {
        bookingId: booking.id,
        quotationNumber: generateReferenceCode('QT'),
        versionNumber: nextVersion,
        subtotal,
        discountAmount,
        taxAmount,
        totalAmount,
        currencyCode,
        terms: input.data.terms ?? null,
        status,
        validUntil: input.data.validUntil
          ? new Date(`${input.data.validUntil}T00:00:00.000Z`)
          : null,
        preparedBy: input.adminUserId,
        items: {
          create: computedItems,
        },
      },
      include: { items: true },
    });

    const nextBookingStatus = input.data.sendImmediately
      ? BookingStatus.QUOTATION_SENT
      : BookingStatus.AWAITING_QUOTATION;

    if (
      booking.status !== BookingStatus.COMPLETED &&
      booking.status !== BookingStatus.CANCELLED &&
      booking.status !== BookingStatus.REJECTED
    ) {
      await tx.booking.update({
        where: { id: booking.id },
        data: { status: nextBookingStatus },
      });
    }

    await recordAuditLog({
      userId: input.adminUserId,
      action: input.data.sendImmediately ? 'QUOTATION_CREATED_AND_SENT' : 'QUOTATION_DRAFT_CREATED',
      entityType: 'quotations',
      entityId: quotation.id,
      newValues: {
        bookingId: booking.id,
        quotationNumber: quotation.quotationNumber,
        versionNumber: quotation.versionNumber,
        totalAmount: quotation.totalAmount,
        status: quotation.status,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return { quotation, customerUserId: booking.customer.userId, bookingNumber: booking.bookingNumber };
  });

  if (input.data.sendImmediately) {
    await safeDispatchNotifications([
      {
        userId: created.customerUserId,
        title: `Quotation ${created.quotation.quotationNumber} Ready`,
        message: `A custom quotation for booking ${created.bookingNumber} is ready for your review.`,
        type: 'QUOTATION',
        relatedEntityType: 'quotations',
        relatedEntityId: created.quotation.id,
        eventKey: `QUOTATION_SENT:${created.quotation.id}`,
      },
    ]);
  }

  return serializeData(created.quotation);
}

export async function sendQuotation(input: {
  adminUserId: bigint;
  quotationId: bigint;
  ipAddress?: string;
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const quotation = await tx.quotation.findUnique({
      where: { id: input.quotationId },
      include: { booking: { include: { customer: true } } },
    });
    if (!quotation) {
      throw AppError.notFound('Quotation not found.', 'QUOTATION_NOT_FOUND');
    }
    if (quotation.status !== QuotationStatus.DRAFT) {
      throw AppError.badRequest('Only DRAFT quotations can be sent.', 'INVALID_QUOTATION_STATUS');
    }

    await tx.quotation.updateMany({
      where: { bookingId: quotation.bookingId, status: QuotationStatus.SENT },
      data: { status: QuotationStatus.SUPERSEDED },
    });

    const saved = await tx.quotation.update({
      where: { id: quotation.id },
      data: { status: QuotationStatus.SENT },
      include: { items: true },
    });

    await tx.booking.update({
      where: { id: quotation.bookingId },
      data: { status: BookingStatus.QUOTATION_SENT },
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'QUOTATION_SENT',
      entityType: 'quotations',
      entityId: quotation.id,
      oldValues: { status: quotation.status },
      newValues: { status: QuotationStatus.SENT },
      ipAddress: input.ipAddress,
      tx,
    });

    return { saved, customerUserId: quotation.booking.customer.userId };
  });

  await safeDispatchNotifications([
    {
      userId: updated.customerUserId,
      title: `Quotation ${updated.saved.quotationNumber} Sent`,
      message: `Please review quotation ${updated.saved.quotationNumber}.`,
      type: 'QUOTATION',
      relatedEntityType: 'quotations',
      relatedEntityId: updated.saved.id,
      eventKey: `QUOTATION_SENT:${updated.saved.id}`,
    },
  ]);

  return serializeData(updated.saved);
}

export async function listAdminQuotations(query: ListAdminQuotationsQuery) {
  const search = query.search?.trim();
  const where: Prisma.QuotationWhereInput = {
    ...(query.status && { status: query.status }),
    ...(query.bookingId && { bookingId: query.bookingId }),
    ...(search && {
      OR: [
        { quotationNumber: { contains: search, mode: 'insensitive' } },
        { booking: { bookingNumber: { contains: search, mode: 'insensitive' } } },
        {
          booking: {
            customer: { user: { fullName: { contains: search, mode: 'insensitive' } } },
          },
        },
        {
          booking: {
            customer: { user: { email: { contains: search, mode: 'insensitive' } } },
          },
        },
      ],
    }),
  };

  const skip = (query.page - 1) * query.pageSize;
  const [items, total] = await Promise.all([
    prisma.quotation.findMany({
      where,
      include: {
        items: true,
        booking: {
          select: {
            id: true,
            bookingNumber: true,
            bookingType: true,
            status: true,
            requestedDate: true,
            service: { select: { id: true, name: true } },
            customer: {
              select: {
                id: true,
                user: { select: { id: true, fullName: true, email: true } },
              },
            },
            contract: {
              select: { id: true, contractNumber: true, status: true },
            },
            invoices: {
              select: { id: true, invoiceNumber: true, status: true, totalAmount: true },
              orderBy: { createdAt: 'desc' },
            },
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { versionNumber: 'desc' }],
      skip,
      take: query.pageSize,
    }),
    prisma.quotation.count({ where }),
  ]);

  return serializeData({
    items,
    pagination: {
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.ceil(total / query.pageSize) || 1,
    },
  });
}

export async function listBookingQuotations(input: {
  userId: bigint;
  role: UserRole;
  bookingId: bigint;
}) {
  const booking = await prisma.booking.findUnique({
    where: { id: input.bookingId },
    select: { id: true, customerId: true },
  });
  if (!booking) {
    throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
  }

  if (input.role === UserRole.CUSTOMER) {
    const customerId = await requireCustomerProfileId(input.userId);
    if (booking.customerId !== customerId) {
      throw AppError.forbidden('You do not have access to this booking.', 'FORBIDDEN');
    }
  } else if (input.role !== UserRole.ADMIN) {
    throw AppError.forbidden('You do not have permission to view quotations.', 'FORBIDDEN');
  }

  const quotations = await prisma.quotation.findMany({
    where: {
      bookingId: booking.id,
      ...(input.role === UserRole.CUSTOMER && { status: { not: QuotationStatus.DRAFT } }),
    },
    include: { items: true },
    orderBy: { versionNumber: 'desc' },
  });

  return serializeData(quotations);
}

export async function respondToQuotation(input: {
  userId: bigint;
  quotationId: bigint;
  data: RespondQuotationInput;
  ipAddress?: string;
}) {
  const customerId = await requireCustomerProfileId(input.userId);

  const updated = await prisma.$transaction(async (tx) => {
    const quotation = await tx.quotation.findUnique({
      where: { id: input.quotationId },
      include: {
        booking: { include: { contract: true } },
        items: true,
      },
    });
    if (!quotation) {
      throw AppError.notFound('Quotation not found.', 'QUOTATION_NOT_FOUND');
    }
    if (quotation.booking.customerId !== customerId) {
      throw AppError.forbidden('You do not have access to this quotation.', 'FORBIDDEN');
    }
    if (quotation.status !== QuotationStatus.SENT) {
      throw AppError.badRequest(
        'Only SENT quotations can be accepted or rejected.',
        'INVALID_QUOTATION_STATUS'
      );
    }

    if (quotation.validUntil) {
      const todayUtc = new Date();
      todayUtc.setUTCHours(0, 0, 0, 0);
      if (quotation.validUntil < todayUtc) {
        await tx.quotation.update({
          where: { id: quotation.id },
          data: { status: QuotationStatus.EXPIRED },
        });
        throw AppError.badRequest('This quotation has expired.', 'QUOTATION_EXPIRED');
      }
    }

    const nextQuoteStatus =
      input.data.decision === 'ACCEPT'
        ? QuotationStatus.ACCEPTED
        : QuotationStatus.REJECTED;
    const nextBookingStatus =
      input.data.decision === 'ACCEPT'
        ? BookingStatus.QUOTATION_ACCEPTED
        : BookingStatus.QUOTATION_REJECTED;

    const saved = await tx.quotation.update({
      where: { id: quotation.id },
      data: {
        status: nextQuoteStatus,
        respondedAt: new Date(),
      },
      include: { items: true },
    });

    await tx.booking.update({
      where: { id: quotation.bookingId },
      data: { status: nextBookingStatus },
    });

    // When a quotation is accepted and no unaccepted contract is blocking it,
    // generate the quotation-priced invoice immediately (keeping booking status at
    // QUOTATION_ACCEPTED so optional contract creation can still proceed).
    let generatedInvoiceResult:
      | Awaited<ReturnType<typeof createInvoiceInTx>>
      | null = null;
    if (
      input.data.decision === 'ACCEPT' &&
      (!quotation.booking.contract ||
        quotation.booking.contract.status === ContractStatus.ACCEPTED)
    ) {
      generatedInvoiceResult = await createInvoiceInTx({
        tx,
        actorUserId: quotation.preparedBy,
        bookingId: quotation.bookingId,
        issueImmediately: true,
        advanceBookingStatus: false,
        allowIdempotentReturn: true,
        ipAddress: input.ipAddress,
      });
    }

    await recordAuditLog({
      userId: input.userId,
      action:
        input.data.decision === 'ACCEPT' ? 'QUOTATION_ACCEPTED' : 'QUOTATION_REJECTED',
      entityType: 'quotations',
      entityId: quotation.id,
      oldValues: { status: quotation.status },
      newValues: {
        status: nextQuoteStatus,
        ...(generatedInvoiceResult && {
          invoiceNumber: generatedInvoiceResult.invoice.invoiceNumber,
        }),
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return {
      saved,
      bookingNumber: quotation.booking.bookingNumber,
      generatedInvoiceResult,
    };
  });

  await safeDispatchNotifications([
    {
      userId: input.userId,
      title: `Quotation ${updated.saved.quotationNumber} ${updated.saved.status}`,
      message: `Your response (${updated.saved.status}) to quotation ${updated.saved.quotationNumber} has been recorded.`,
      type: 'QUOTATION',
      relatedEntityType: 'quotations',
      relatedEntityId: updated.saved.id,
      eventKey: `QUOTATION_CUST_RESP:${updated.saved.id}:${updated.saved.status}`,
    },
    ...(updated.generatedInvoiceResult?.justIssued
      ? [
          {
            userId: input.userId,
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

  await notifyActiveAdmins({
    title: `Quotation ${updated.saved.quotationNumber} ${updated.saved.status}`,
    message: `Customer ${updated.saved.status.toLowerCase()} quotation ${updated.saved.quotationNumber} for booking ${updated.bookingNumber}.`,
    type: 'QUOTATION',
    relatedEntityType: 'quotations',
    relatedEntityId: updated.saved.id,
    eventKey: `ADMIN_QUOTATION_RESP:${updated.saved.id}:${updated.saved.status}`,
  });

  return serializeData(updated.saved);
}

export async function upsertContract(input: {
  adminUserId: bigint;
  bookingId: bigint;
  data: UpsertContractInput;
  ipAddress?: string;
}) {
  const saved = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      include: { customer: true, contract: true },
    });
    if (!booking) {
      throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
    }

    if (booking.contract && booking.contract.status === ContractStatus.ACCEPTED) {
      throw AppError.badRequest(
        'An accepted contract cannot be overwritten.',
        'CONTRACT_ALREADY_ACCEPTED'
      );
    }

    const nextStatus = input.data.sendImmediately
      ? ContractStatus.SENT
      : ContractStatus.DRAFT;

    const contract = booking.contract
      ? await tx.contract.update({
          where: { id: booking.contract.id },
          data: {
            contractText: input.data.contractText,
            status: nextStatus,
          },
        })
      : await tx.contract.create({
          data: {
            bookingId: booking.id,
            contractNumber: generateReferenceCode('CT'),
            contractText: input.data.contractText,
            status: nextStatus,
            createdBy: input.adminUserId,
          },
        });

    if (
      input.data.sendImmediately &&
      (booking.status === BookingStatus.APPROVED ||
        booking.status === BookingStatus.QUOTATION_ACCEPTED)
    ) {
      await tx.booking.update({
        where: { id: booking.id },
        data: { status: BookingStatus.AWAITING_CONTRACT },
      });
    }

    await recordAuditLog({
      userId: input.adminUserId,
      action: booking.contract ? 'CONTRACT_UPDATED' : 'CONTRACT_CREATED',
      entityType: 'contracts',
      entityId: contract.id,
      newValues: {
        bookingId: booking.id,
        contractNumber: contract.contractNumber,
        status: contract.status,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return { contract, customerUserId: booking.customer.userId, bookingNumber: booking.bookingNumber };
  });

  if (input.data.sendImmediately) {
    await safeDispatchNotifications([
      {
        userId: saved.customerUserId,
        title: `Contract ${saved.contract.contractNumber} Ready`,
        message: `Please review and accept the service contract for booking ${saved.bookingNumber}.`,
        type: 'CONTRACT',
        relatedEntityType: 'contracts',
        relatedEntityId: saved.contract.id,
        eventKey: `CONTRACT_SENT:${saved.contract.id}:${saved.contract.updatedAt.getTime()}`,
      },
    ]);
  }

  return serializeData(saved.contract);
}

export async function sendContract(input: {
  adminUserId: bigint;
  contractId: bigint;
  ipAddress?: string;
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const contract = await tx.contract.findUnique({
      where: { id: input.contractId },
      include: { booking: { include: { customer: true } } },
    });
    if (!contract) {
      throw AppError.notFound('Contract not found.', 'CONTRACT_NOT_FOUND');
    }
    if (contract.status !== ContractStatus.DRAFT) {
      throw AppError.badRequest('Only DRAFT contracts can be sent.', 'INVALID_CONTRACT_STATUS');
    }

    const saved = await tx.contract.update({
      where: { id: contract.id },
      data: { status: ContractStatus.SENT },
    });

    if (
      contract.booking.status === BookingStatus.APPROVED ||
      contract.booking.status === BookingStatus.QUOTATION_ACCEPTED
    ) {
      await tx.booking.update({
        where: { id: contract.bookingId },
        data: { status: BookingStatus.AWAITING_CONTRACT },
      });
    }

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'CONTRACT_SENT',
      entityType: 'contracts',
      entityId: contract.id,
      oldValues: { status: contract.status },
      newValues: { status: ContractStatus.SENT },
      ipAddress: input.ipAddress,
      tx,
    });

    return { saved, customerUserId: contract.booking.customer.userId };
  });

  await safeDispatchNotifications([
    {
      userId: updated.customerUserId,
      title: `Contract ${updated.saved.contractNumber} Sent`,
      message: `Your service contract is ready for acceptance.`,
      type: 'CONTRACT',
      relatedEntityType: 'contracts',
      relatedEntityId: updated.saved.id,
      eventKey: `CONTRACT_SENT:${updated.saved.id}:${updated.saved.updatedAt.getTime()}`,
    },
  ]);

  return serializeData(updated.saved);
}

export async function getBookingContract(input: {
  userId: bigint;
  role: UserRole;
  bookingId: bigint;
}) {
  const booking = await prisma.booking.findUnique({
    where: { id: input.bookingId },
    include: { contract: true },
  });
  if (!booking) {
    throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
  }

  if (input.role === UserRole.CUSTOMER) {
    const customerId = await requireCustomerProfileId(input.userId);
    if (booking.customerId !== customerId) {
      throw AppError.forbidden('You do not have access to this contract.', 'FORBIDDEN');
    }
    if (!booking.contract || booking.contract.status === ContractStatus.DRAFT) {
      throw AppError.notFound('Contract not found.', 'CONTRACT_NOT_FOUND');
    }
  } else if (input.role !== UserRole.ADMIN) {
    throw AppError.forbidden('You do not have permission to view contracts.', 'FORBIDDEN');
  } else if (!booking.contract) {
    throw AppError.notFound('Contract not found.', 'CONTRACT_NOT_FOUND');
  }

  return serializeData(booking.contract);
}

export async function respondToContract(input: {
  userId: bigint;
  contractId: bigint;
  data: RespondContractInput;
  ipAddress?: string;
}) {
  const customerId = await requireCustomerProfileId(input.userId);

  const updated = await prisma.$transaction(async (tx) => {
    const contract = await tx.contract.findUnique({
      where: { id: input.contractId },
      include: {
        booking: {
          include: {
            quotations: {
              where: { status: QuotationStatus.ACCEPTED },
              take: 1,
            },
          },
        },
      },
    });
    if (!contract) {
      throw AppError.notFound('Contract not found.', 'CONTRACT_NOT_FOUND');
    }
    if (contract.booking.customerId !== customerId) {
      throw AppError.forbidden('You do not have access to this contract.', 'FORBIDDEN');
    }
    if (contract.status !== ContractStatus.SENT) {
      throw AppError.badRequest(
        'Only SENT contracts can be accepted or declined.',
        'INVALID_CONTRACT_STATUS'
      );
    }

    const nextStatus =
      input.data.decision === 'ACCEPT'
        ? ContractStatus.ACCEPTED
        : ContractStatus.DECLINED;

    const saved = await tx.contract.update({
      where: { id: contract.id },
      data: {
        status: nextStatus,
        ...(input.data.decision === 'ACCEPT' && { acceptedByCustomerAt: new Date() }),
      },
    });

    if (
      input.data.decision === 'ACCEPT' &&
      contract.booking.status === BookingStatus.AWAITING_CONTRACT
    ) {
      await tx.booking.update({
        where: { id: contract.bookingId },
        data: { status: BookingStatus.AWAITING_PAYMENT },
      });
    }

    let generatedInvoiceResult:
      | Awaited<ReturnType<typeof createInvoiceInTx>>
      | null = null;
    if (
      input.data.decision === 'ACCEPT' &&
      (contract.booking.bookingType === BookingType.STANDARD ||
        contract.booking.quotations.length > 0)
    ) {
      generatedInvoiceResult = await createInvoiceInTx({
        tx,
        actorUserId: contract.createdBy,
        bookingId: contract.bookingId,
        issueImmediately: true,
        advanceBookingStatus: true,
        allowIdempotentReturn: true,
        ipAddress: input.ipAddress,
      });
    }

    await recordAuditLog({
      userId: input.userId,
      action:
        input.data.decision === 'ACCEPT' ? 'CONTRACT_ACCEPTED' : 'CONTRACT_DECLINED',
      entityType: 'contracts',
      entityId: contract.id,
      oldValues: { status: contract.status },
      newValues: {
        status: nextStatus,
        ...(generatedInvoiceResult && {
          invoiceNumber: generatedInvoiceResult.invoice.invoiceNumber,
        }),
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return {
      saved,
      bookingNumber: contract.booking.bookingNumber,
      generatedInvoiceResult,
    };
  });

  if (updated.generatedInvoiceResult?.justIssued) {
    await safeDispatchNotifications([
      {
        userId: input.userId,
        title: `Invoice ${updated.generatedInvoiceResult.invoice.invoiceNumber} Issued`,
        message: `Invoice ${updated.generatedInvoiceResult.invoice.invoiceNumber} for ${updated.generatedInvoiceResult.invoice.totalAmount.toFixed(2)} ${updated.generatedInvoiceResult.invoice.currencyCode} is ready for bank transfer payment.`,
        type: 'PAYMENT',
        relatedEntityType: 'invoices',
        relatedEntityId: updated.generatedInvoiceResult.invoice.id,
        eventKey: `INVOICE_ISSUED:${updated.generatedInvoiceResult.invoice.id}`,
      },
    ]);
  }

  await notifyActiveAdmins({
    title: `Contract ${updated.saved.contractNumber} ${updated.saved.status}`,
    message: `Customer ${updated.saved.status.toLowerCase()} contract ${updated.saved.contractNumber} for booking ${updated.bookingNumber}.`,
    type: 'CONTRACT',
    relatedEntityType: 'contracts',
    relatedEntityId: updated.saved.id,
    eventKey: `ADMIN_CONTRACT_RESP:${updated.saved.id}:${updated.saved.status}:${updated.saved.updatedAt.getTime()}`,
  });

  return serializeData(updated.saved);
}

export async function deleteQuotationByAdmin(input: {
  adminUserId: bigint;
  quotationId: bigint;
  ipAddress?: string;
}) {
  const deleted = await prisma.$transaction(async (tx) => {
    const existing = await tx.quotation.findUnique({
      where: { id: input.quotationId },
      include: {
        booking: {
          include: {
            quotations: { select: { id: true, status: true } },
          },
        },
      },
    });
    if (!existing) {
      throw AppError.notFound('Quotation not found.', 'QUOTATION_NOT_FOUND');
    }

    await tx.quotation.delete({ where: { id: existing.id } });

    const remainingAccepted = existing.booking.quotations.some(
      (q) => q.id !== existing.id && q.status === QuotationStatus.ACCEPTED
    );
    const remainingSent = existing.booking.quotations.some(
      (q) => q.id !== existing.id && q.status === QuotationStatus.SENT
    );
    if (existing.booking.status === BookingStatus.QUOTATION_SENT && !remainingSent) {
      await tx.booking.update({
        where: { id: existing.bookingId },
        data: { status: BookingStatus.AWAITING_QUOTATION },
      });
    } else if (existing.booking.status === BookingStatus.QUOTATION_ACCEPTED && !remainingAccepted) {
      await tx.booking.update({
        where: { id: existing.bookingId },
        data: {
          status: remainingSent
            ? BookingStatus.QUOTATION_SENT
            : BookingStatus.AWAITING_QUOTATION,
        },
      });
    }

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'QUOTATION_DELETED',
      entityType: 'quotations',
      entityId: existing.id,
      oldValues: {
        bookingId: existing.bookingId,
        quotationNumber: existing.quotationNumber,
        status: existing.status,
        totalAmount: existing.totalAmount,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return {
      deletedQuotationId: existing.id,
      quotationNumber: existing.quotationNumber,
    };
  });

  return serializeData(deleted);
}

export async function deleteContractByAdmin(input: {
  adminUserId: bigint;
  contractId: bigint;
  ipAddress?: string;
}) {
  const deleted = await prisma.$transaction(async (tx) => {
    const existing = await tx.contract.findUnique({
      where: { id: input.contractId },
      include: {
        booking: {
          select: { id: true, status: true, bookingType: true },
        },
      },
    });
    if (!existing) {
      throw AppError.notFound('Contract not found.', 'CONTRACT_NOT_FOUND');
    }

    await tx.contract.delete({ where: { id: existing.id } });

    if (existing.booking.status === BookingStatus.AWAITING_CONTRACT) {
      await tx.booking.update({
        where: { id: existing.bookingId },
        data: {
          status:
            existing.booking.bookingType === BookingType.CUSTOM
              ? BookingStatus.QUOTATION_ACCEPTED
              : BookingStatus.APPROVED,
        },
      });
    }

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'CONTRACT_DELETED',
      entityType: 'contracts',
      entityId: existing.id,
      oldValues: {
        bookingId: existing.bookingId,
        contractNumber: existing.contractNumber,
        status: existing.status,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return {
      deletedContractId: existing.id,
      contractNumber: existing.contractNumber,
    };
  });

  return serializeData(deleted);
}
