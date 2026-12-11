import { Prisma, StatementStatus, UserRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { buildTelegramLink } from '../utils/contact';
import { buildBookingDocumentPdfBuffer } from '../utils/pdfReport';
import { generateReferenceCode } from '../utils/refCode';
import { serializeData } from '../utils/serializer';
import { CreateBookingStatementInput } from '../validators/statementDelivery.validator';
import { recordAuditLog } from './audit.service';
import { requireCustomerProfileId, safeDispatchNotifications } from './domainHelpers';

const statementInclude = {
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
      package: { select: { id: true, name: true, price: true } },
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
  issuedByUser: { select: { id: true, fullName: true } },
};

function enrichStatement(st: any) {
  if (!st?.booking?.customer) return st;
  return {
    ...st,
    booking: {
      ...st.booking,
      customer: {
        ...st.booking.customer,
        telegramLink: buildTelegramLink(st.booking.customer.telegramUsername),
      },
    },
  };
}

export async function issueBookingStatementByAdmin(input: {
  adminUserId: bigint;
  bookingId: bigint;
  data: CreateBookingStatementInput;
  ipAddress?: string;
}) {
  const result = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      include: {
        service: true,
        package: true,
        customer: { include: { user: true } },
        quotations: { orderBy: { versionNumber: 'desc' } },
        invoices: { where: { status: { not: 'VOID' } }, orderBy: { createdAt: 'desc' } },
      },
    });

    if (!booking) {
      throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
    }

    const settings = await tx.studioSetting.findFirst({ orderBy: { id: 'asc' } });
    const currencyCode = settings?.currencyCode ?? 'ETB';
    const depositPct = settings?.depositPercentage ?? new Prisma.Decimal('30.00');

    const activeInvoice = booking.invoices[0];
    const acceptedOrSentQuote =
      booking.quotations.find((q) => q.status === 'ACCEPTED') ??
      booking.quotations.find((q) => q.status === 'SENT');

    let agreedAmount: Prisma.Decimal;
    if (input.data.agreedAmount !== undefined) {
      agreedAmount = new Prisma.Decimal(input.data.agreedAmount.toFixed(2));
    } else if (activeInvoice) {
      agreedAmount = activeInvoice.totalAmount;
    } else if (acceptedOrSentQuote) {
      agreedAmount = acceptedOrSentQuote.totalAmount;
    } else if (booking.package?.price) {
      agreedAmount = booking.package.price;
    } else if (booking.service.basePrice) {
      agreedAmount = booking.service.basePrice;
    } else {
      throw AppError.badRequest(
        'Cannot issue booking statement without an agreed amount, quotation, or package price.',
        'AGREED_AMOUNT_REQUIRED'
      );
    }

    const depositRequired = agreedAmount.mul(depositPct).div(100).toDecimalPlaces(2);
    const paidAmount = booking.invoices
      .reduce((acc, inv) => acc.plus(inv.amountPaid), new Prisma.Decimal(0))
      .toDecimalPlaces(2);
    const diff = agreedAmount.minus(paidAmount);
    const remainingBalance = (diff.lt(0) ? new Prisma.Decimal(0) : diff).toDecimalPlaces(2);

    await tx.bookingStatement.updateMany({
      where: { bookingId: booking.id, status: StatementStatus.ISSUED },
      data: { status: StatementStatus.SUPERSEDED },
    });

    const statement = await tx.bookingStatement.create({
      data: {
        bookingId: booking.id,
        statementNumber: generateReferenceCode('ST'),
        agreedAmount,
        depositRequired,
        paidAmount,
        remainingBalance,
        currencyCode,
        terms: input.data.terms ?? acceptedOrSentQuote?.terms ?? null,
        notes: input.data.notes ?? null,
        status: StatementStatus.ISSUED,
        issuedBy: input.adminUserId,
      },
      include: statementInclude,
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'BOOKING_STATEMENT_ISSUED',
      entityType: 'booking_statements',
      entityId: statement.id,
      newValues: {
        bookingId: booking.id,
        statementNumber: statement.statementNumber,
        agreedAmount: statement.agreedAmount,
        paidAmount: statement.paidAmount,
        remainingBalance: statement.remainingBalance,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return {
      statement,
      customerUserId: booking.customer.userId,
      bookingNumber: booking.bookingNumber,
    };
  });

  await safeDispatchNotifications([
    {
      userId: result.customerUserId,
      title: `Booking Statement Issued: ${result.statement.statementNumber}`,
      message: `A booking statement for booking ${result.bookingNumber} is ready to view and download in My Statements.`,
      type: 'BILLING',
      relatedEntityType: 'booking_statements',
      relatedEntityId: result.statement.id,
      eventKey: `BOOKING_STATEMENT_ISSUED:${result.statement.id}`,
    },
  ]);

  return serializeData(enrichStatement(result.statement));
}

export async function listAdminStatements() {
  const statements = await prisma.bookingStatement.findMany({
    include: statementInclude,
    orderBy: { issuedAt: 'desc' },
  });
  return serializeData(statements.map(enrichStatement));
}

export async function listCustomerStatements(userId: bigint) {
  const customerId = await requireCustomerProfileId(userId);
  const statements = await prisma.bookingStatement.findMany({
    where: { booking: { customerId } },
    include: statementInclude,
    orderBy: { issuedAt: 'desc' },
  });
  return serializeData(statements.map(enrichStatement));
}

async function loadStudioDocumentHeader() {
  const settings = await prisma.studioSetting.findFirst({ orderBy: { id: 'asc' } });
  return {
    name: settings?.studioName ?? 'Deva Photography Studio',
    phone: settings?.studioPhone ?? null,
    email: settings?.studioEmail ?? null,
    address: settings?.studioAddress ?? null,
    depositPercentage: settings?.depositPercentage ?? new Prisma.Decimal('30.00'),
  };
}

export async function getAuthorizedStatementPdf(input: {
  userId: bigint;
  role: UserRole;
  statementId: bigint;
}) {
  const st = await prisma.bookingStatement.findUnique({
    where: { id: input.statementId },
    include: statementInclude,
  });
  if (!st) {
    throw AppError.notFound('Booking statement not found.', 'STATEMENT_NOT_FOUND');
  }
  if (input.role === UserRole.CUSTOMER) {
    const customerId = await requireCustomerProfileId(input.userId);
    if (st.booking.customer.id !== customerId) {
      throw AppError.forbidden('You do not have access to this statement.', 'FORBIDDEN');
    }
  } else if (input.role !== UserRole.ADMIN) {
    throw AppError.forbidden('Access denied.', 'FORBIDDEN');
  }

  const studio = await loadStudioDocumentHeader();
  const buffer = buildBookingDocumentPdfBuffer({
    documentType: 'BOOKING STATEMENT',
    documentNumber: st.statementNumber,
    documentDateIso: st.issuedAt.toISOString(),
    documentStatus: st.status,
    studio,
    customer: {
      fullName: st.booking.customer.user.fullName,
      phone: st.booking.customer.user.phone,
      telegramUsername: st.booking.customer.telegramUsername,
    },
    booking: {
      bookingNumber: st.booking.bookingNumber,
      serviceName: st.booking.service.name,
      packageName: st.booking.package?.name,
      appointmentDate: st.booking.requestedDate.toISOString().slice(0, 10),
      appointmentTime: st.booking.requestedStartTime
        ? st.booking.requestedStartTime.toISOString().slice(11, 16)
        : null,
      location: st.booking.location,
    },
    financials: {
      currencyCode: st.currencyCode,
      agreedAmount: st.agreedAmount.toFixed(2),
      depositRequired: st.depositRequired.toFixed(2),
      paidAmount: st.paidAmount.toFixed(2),
      remainingBalance: st.remainingBalance.toFixed(2),
    },
    terms: st.terms,
    notes: st.notes,
  });

  return { filename: `${st.statementNumber}.pdf`, buffer };
}

export async function getAuthorizedQuotationPdf(input: {
  userId: bigint;
  role: UserRole;
  quotationId: bigint;
}) {
  const quotation = await prisma.quotation.findUnique({
    where: { id: input.quotationId },
    include: {
      items: true,
      booking: {
        include: {
          service: true,
          package: true,
          customer: { include: { user: true } },
          invoices: { where: { status: { not: 'VOID' } } },
        },
      },
    },
  });
  if (!quotation) {
    throw AppError.notFound('Quotation not found.', 'QUOTATION_NOT_FOUND');
  }

  if (input.role === UserRole.CUSTOMER) {
    const customerId = await requireCustomerProfileId(input.userId);
    if (quotation.booking.customerId !== customerId) {
      throw AppError.forbidden('You do not have access to this quotation.', 'FORBIDDEN');
    }
    if (quotation.status === 'DRAFT') {
      throw AppError.notFound('Quotation not found.', 'QUOTATION_NOT_FOUND');
    }
  } else if (input.role !== UserRole.ADMIN) {
    throw AppError.forbidden('Access denied.', 'FORBIDDEN');
  }

  const studio = await loadStudioDocumentHeader();
  const depositRequired = quotation.totalAmount
    .mul(studio.depositPercentage)
    .div(100)
    .toDecimalPlaces(2);
  const paidAmount = quotation.booking.invoices
    .reduce((acc, inv) => acc.plus(inv.amountPaid), new Prisma.Decimal(0))
    .toDecimalPlaces(2);
  const diff = quotation.totalAmount.minus(paidAmount);
  const remainingBalance = (diff.lt(0) ? new Prisma.Decimal(0) : diff).toDecimalPlaces(2);

  const buffer = buildBookingDocumentPdfBuffer({
    documentType: 'QUOTATION',
    documentNumber: quotation.quotationNumber,
    documentDateIso: quotation.createdAt.toISOString(),
    documentStatus: quotation.status,
    studio,
    customer: {
      fullName: quotation.booking.customer.user.fullName,
      phone: quotation.booking.customer.user.phone,
      telegramUsername: quotation.booking.customer.telegramUsername,
    },
    booking: {
      bookingNumber: quotation.booking.bookingNumber,
      serviceName: quotation.booking.service.name,
      packageName: quotation.booking.package?.name,
      appointmentDate: quotation.booking.requestedDate.toISOString().slice(0, 10),
      appointmentTime: quotation.booking.requestedStartTime
        ? quotation.booking.requestedStartTime.toISOString().slice(11, 16)
        : null,
      location: quotation.booking.location,
    },
    financials: {
      currencyCode: quotation.currencyCode,
      subtotal: quotation.subtotal.toFixed(2),
      discountAmount: quotation.discountAmount.toFixed(2),
      taxAmount: quotation.taxAmount.toFixed(2),
      agreedAmount: quotation.totalAmount.toFixed(2),
      depositRequired: depositRequired.toFixed(2),
      paidAmount: paidAmount.toFixed(2),
      remainingBalance: remainingBalance.toFixed(2),
    },
    lineItems: quotation.items.map((it) => ({
      description: it.description,
      quantity: it.quantity.toFixed(2),
      unitPrice: it.unitPrice.toFixed(2),
      lineTotal: it.lineTotal.toFixed(2),
    })),
    terms: quotation.terms,
    notes: quotation.validUntil
      ? `Valid until: ${quotation.validUntil.toISOString().slice(0, 10)}`
      : null,
  });

  return { filename: `${quotation.quotationNumber}.pdf`, buffer };
}

export async function getAuthorizedInvoicePdf(input: {
  userId: bigint;
  role: UserRole;
  invoiceId: bigint;
}) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: input.invoiceId },
    include: {
      booking: {
        include: {
          service: true,
          package: true,
          customer: { include: { user: true } },
        },
      },
    },
  });
  if (!invoice) {
    throw AppError.notFound('Invoice not found.', 'INVOICE_NOT_FOUND');
  }

  if (input.role === UserRole.CUSTOMER) {
    const customerId = await requireCustomerProfileId(input.userId);
    if (invoice.booking.customerId !== customerId) {
      throw AppError.forbidden('You do not have access to this invoice.', 'FORBIDDEN');
    }
    if (invoice.status === 'DRAFT') {
      throw AppError.notFound('Invoice not found.', 'INVOICE_NOT_FOUND');
    }
  } else if (input.role !== UserRole.ADMIN) {
    throw AppError.forbidden('Access denied.', 'FORBIDDEN');
  }

  const studio = await loadStudioDocumentHeader();
  const depositRequired = invoice.totalAmount
    .mul(studio.depositPercentage)
    .div(100)
    .toDecimalPlaces(2);

  const buffer = buildBookingDocumentPdfBuffer({
    documentType: 'INVOICE',
    documentNumber: invoice.invoiceNumber,
    documentDateIso: invoice.createdAt.toISOString(),
    documentStatus: invoice.status,
    studio,
    customer: {
      fullName: invoice.booking.customer.user.fullName,
      phone: invoice.booking.customer.user.phone,
      telegramUsername: invoice.booking.customer.telegramUsername,
    },
    booking: {
      bookingNumber: invoice.booking.bookingNumber,
      serviceName: invoice.booking.service.name,
      packageName: invoice.booking.package?.name,
      appointmentDate: invoice.booking.requestedDate.toISOString().slice(0, 10),
      appointmentTime: invoice.booking.requestedStartTime
        ? invoice.booking.requestedStartTime.toISOString().slice(11, 16)
        : null,
      location: invoice.booking.location,
    },
    financials: {
      currencyCode: invoice.currencyCode,
      subtotal: invoice.subtotal.toFixed(2),
      discountAmount: invoice.discountAmount.toFixed(2),
      taxAmount: invoice.taxAmount.toFixed(2),
      agreedAmount: invoice.totalAmount.toFixed(2),
      depositRequired: depositRequired.toFixed(2),
      paidAmount: invoice.amountPaid.toFixed(2),
      remainingBalance: invoice.balanceDue.toFixed(2),
      itemQuantity: invoice.itemQuantity ?? null,
      pricePerItem: invoice.pricePerItem?.toFixed(2) ?? null,
      calculatedTotal: invoice.calculatedTotal?.toFixed(2) ?? null,
      priceAdjustmentReason: invoice.priceAdjustmentReason ?? null,
    },
    notes: invoice.dueDate ? `Due Date: ${invoice.dueDate.toISOString().slice(0, 10)}` : null,
  });

  return { filename: `${invoice.invoiceNumber}.pdf`, buffer };
}

export async function supersedeStatementByAdmin(input: {
  adminUserId: bigint;
  statementId: bigint;
  ipAddress?: string;
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.bookingStatement.findUnique({
      where: { id: input.statementId },
      include: statementInclude,
    });
    if (!existing) {
      throw AppError.notFound('Booking statement not found.', 'STATEMENT_NOT_FOUND');
    }
    if (existing.status === StatementStatus.SUPERSEDED) {
      throw AppError.badRequest(
        'This booking statement is already superseded/archived.',
        'STATEMENT_ALREADY_SUPERSEDED'
      );
    }

    const saved = await tx.bookingStatement.update({
      where: { id: existing.id },
      data: { status: StatementStatus.SUPERSEDED },
      include: statementInclude,
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'BOOKING_STATEMENT_SUPERSEDED',
      entityType: 'booking_statements',
      entityId: existing.id,
      oldValues: { status: existing.status, statementNumber: existing.statementNumber },
      newValues: { status: StatementStatus.SUPERSEDED },
      ipAddress: input.ipAddress,
      tx,
    });

    return saved;
  });

  return serializeData(enrichStatement(updated));
}

export async function deleteStatementByAdmin(input: {
  adminUserId: bigint;
  statementId: bigint;
  ipAddress?: string;
}) {
  const deleted = await prisma.$transaction(async (tx) => {
    const existing = await tx.bookingStatement.findUnique({
      where: { id: input.statementId },
      include: {
        booking: {
          select: { id: true, bookingNumber: true },
        },
      },
    });
    if (!existing) {
      throw AppError.notFound('Booking statement not found.', 'STATEMENT_NOT_FOUND');
    }

    await tx.bookingStatement.delete({ where: { id: existing.id } });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'BOOKING_STATEMENT_DELETED',
      entityType: 'booking_statements',
      entityId: existing.id,
      oldValues: {
        bookingId: existing.bookingId,
        bookingNumber: existing.booking.bookingNumber,
        statementNumber: existing.statementNumber,
        agreedAmount: existing.agreedAmount,
        status: existing.status,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return {
      deletedStatementId: existing.id,
      statementNumber: existing.statementNumber,
    };
  });

  return serializeData(deleted);
}
