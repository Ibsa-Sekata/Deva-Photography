import { BookingStatus, BookingType, InvoiceStatus, PaymentStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';

type TxClient = Prisma.TransactionClient;

export interface DeletedCountsSummary {
  bookings: number;
  appointments: number;
  statements: number;
  quotations: number;
  contracts: number;
  invoices: number;
  payments: number;
  paymentVerificationEvents: number;
  receipts: number;
  externalDeliveries: number;
  feedback: number;
  notifications?: number;
  otherRecords: number;
}

export async function deletePaymentSubtreesInTx(
  tx: TxClient,
  paymentIds: bigint[]
): Promise<{
  deletedPaymentsCount: number;
  deletedReceiptsCount: number;
  deletedEventsCount: number;
  receiptFilePaths: string[];
}> {
  if (paymentIds.length === 0) {
    return {
      deletedPaymentsCount: 0,
      deletedReceiptsCount: 0,
      deletedEventsCount: 0,
      receiptFilePaths: [],
    };
  }

  const receipts = await tx.paymentReceipt.findMany({
    where: { paymentId: { in: paymentIds } },
    select: { id: true, filePath: true },
  });

  const deletedEvents = await tx.paymentVerificationEvent.deleteMany({
    where: { paymentId: { in: paymentIds } },
  });
  const deletedReceipts = await tx.paymentReceipt.deleteMany({
    where: { paymentId: { in: paymentIds } },
  });
  const deletedPayments = await tx.payment.deleteMany({
    where: { id: { in: paymentIds } },
  });

  return {
    deletedPaymentsCount: deletedPayments.count,
    deletedReceiptsCount: deletedReceipts.count,
    deletedEventsCount: deletedEvents.count,
    receiptFilePaths: receipts.map((r) => r.filePath),
  };
}

export async function deleteInvoiceSubtreesInTx(
  tx: TxClient,
  invoiceIds: bigint[]
): Promise<{
  deletedInvoicesCount: number;
  deletedPaymentsCount: number;
  deletedReceiptsCount: number;
  deletedEventsCount: number;
  receiptFilePaths: string[];
}> {
  if (invoiceIds.length === 0) {
    return {
      deletedInvoicesCount: 0,
      deletedPaymentsCount: 0,
      deletedReceiptsCount: 0,
      deletedEventsCount: 0,
      receiptFilePaths: [],
    };
  }

  const payments = await tx.payment.findMany({
    where: { invoiceId: { in: invoiceIds } },
    select: { id: true },
  });
  const paymentRes = await deletePaymentSubtreesInTx(
    tx,
    payments.map((p) => p.id)
  );
  const deletedInvoices = await tx.invoice.deleteMany({
    where: { id: { in: invoiceIds } },
  });

  return {
    deletedInvoicesCount: deletedInvoices.count,
    ...paymentRes,
  };
}

export async function recalculateInvoiceAndBookingAfterPaymentChangeInTx(
  tx: TxClient,
  invoiceId: bigint
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "invoices" WHERE id = ${invoiceId} FOR UPDATE`;

  const invoice = await tx.invoice.findUnique({
    where: { id: invoiceId },
    include: { booking: true },
  });
  if (!invoice || invoice.status === InvoiceStatus.VOID || invoice.status === InvoiceStatus.DRAFT) {
    return;
  }

  const agg = await tx.payment.aggregate({
    where: {
      invoiceId,
      status: PaymentStatus.APPROVED,
    },
    _sum: { amount: true },
  });

  const amountPaid = (agg._sum.amount ?? new Prisma.Decimal(0)).toDecimalPlaces(2);
  const balanceDue = Prisma.Decimal.max(
    new Prisma.Decimal(0),
    invoice.totalAmount.minus(amountPaid)
  ).toDecimalPlaces(2);

  const nextInvoiceStatus = balanceDue.lte(0)
    ? InvoiceStatus.PAID
    : amountPaid.gt(0)
      ? InvoiceStatus.PARTIALLY_PAID
      : InvoiceStatus.ISSUED;

  await tx.invoice.update({
    where: { id: invoiceId },
    data: {
      amountPaid,
      balanceDue,
      status: nextInvoiceStatus,
    },
  });

  const booking = invoice.booking;
  if (
    amountPaid.eq(0) &&
    (booking.status === BookingStatus.PARTIALLY_PAID ||
      booking.status === BookingStatus.CONFIRMED)
  ) {
    await tx.booking.update({
      where: { id: booking.id },
      data: { status: BookingStatus.AWAITING_PAYMENT },
    });
  } else if (
    amountPaid.gt(0) &&
    balanceDue.gt(0) &&
    (booking.status === BookingStatus.AWAITING_PAYMENT ||
      booking.status === BookingStatus.APPROVED ||
      booking.status === BookingStatus.QUOTATION_ACCEPTED ||
      booking.status === BookingStatus.CONFIRMED)
  ) {
    await tx.booking.update({
      where: { id: booking.id },
      data: { status: BookingStatus.PARTIALLY_PAID },
    });
  }
}

export async function syncBookingStatusAfterInvoiceDeletionInTx(
  tx: TxClient,
  bookingId: bigint
): Promise<void> {
  const booking = await tx.booking.findUnique({
    where: { id: bookingId },
    include: {
      invoices: { where: { status: { not: InvoiceStatus.VOID } } },
      quotations: { select: { status: true } },
      contract: { select: { status: true } },
    },
  });
  if (!booking) return;

  const activeInvoices = booking.invoices;
  const totalPaid = activeInvoices.reduce(
    (sum, inv) => sum.plus(inv.amountPaid),
    new Prisma.Decimal(0)
  );
  const totalDue = activeInvoices.reduce(
    (sum, inv) => sum.plus(inv.balanceDue),
    new Prisma.Decimal(0)
  );

  if (
    activeInvoices.length === 0 &&
    (booking.status === BookingStatus.AWAITING_PAYMENT ||
      booking.status === BookingStatus.PARTIALLY_PAID ||
      booking.status === BookingStatus.CONFIRMED)
  ) {
    const hasAcceptedQuote = booking.quotations.some((q) => q.status === 'ACCEPTED');
    let nextStatus: BookingStatus = BookingStatus.APPROVED;
    if (booking.contract && booking.contract.status !== 'ACCEPTED') {
      nextStatus = BookingStatus.AWAITING_CONTRACT;
    } else if (booking.bookingType === BookingType.CUSTOM) {
      nextStatus = hasAcceptedQuote
        ? BookingStatus.QUOTATION_ACCEPTED
        : BookingStatus.AWAITING_QUOTATION;
    }
    await tx.booking.update({
      where: { id: booking.id },
      data: { status: nextStatus },
    });
    return;
  }

  if (
    activeInvoices.length > 0 &&
    totalPaid.eq(0) &&
    totalDue.gt(0) &&
    (booking.status === BookingStatus.PARTIALLY_PAID || booking.status === BookingStatus.CONFIRMED)
  ) {
    await tx.booking.update({
      where: { id: booking.id },
      data: { status: BookingStatus.AWAITING_PAYMENT },
    });
  }
}

export async function deleteBookingSubtreesInTx(
  tx: TxClient,
  bookingIds: bigint[]
): Promise<{
  counts: DeletedCountsSummary;
  filePaths: string[];
}> {
  if (bookingIds.length === 0) {
    return {
      counts: {
        bookings: 0,
        appointments: 0,
        statements: 0,
        quotations: 0,
        contracts: 0,
        invoices: 0,
        payments: 0,
        paymentVerificationEvents: 0,
        receipts: 0,
        externalDeliveries: 0,
        feedback: 0,
        otherRecords: 0,
      },
      filePaths: [],
    };
  }

  const bookings = await tx.booking.findMany({
    where: { id: { in: bookingIds } },
    select: { id: true, requestedStartTime: true },
  });
  const appointmentsCount = bookings.filter((b) => b.requestedStartTime !== null).length;

  const invoices = await tx.invoice.findMany({
    where: { bookingId: { in: bookingIds } },
    select: { id: true },
  });
  const invoiceRes = await deleteInvoiceSubtreesInTx(
    tx,
    invoices.map((i) => i.id)
  );

  const deletedStatements = await tx.bookingStatement.deleteMany({
    where: { bookingId: { in: bookingIds } },
  });
  const deletedDeliveries = await tx.externalDelivery.deleteMany({
    where: { bookingId: { in: bookingIds } },
  });
  const deletedFeedback = await tx.feedback.deleteMany({
    where: { bookingId: { in: bookingIds } },
  });
  const deletedContracts = await tx.contract.deleteMany({
    where: { bookingId: { in: bookingIds } },
  });
  const deletedQuotations = await tx.quotation.deleteMany({
    where: { bookingId: { in: bookingIds } },
  });

  // Clean up any legacy studio job / gallery / photo records if present for these bookings
  const jobs = await tx.photographyJob.findMany({
    where: { bookingId: { in: bookingIds } },
    select: { id: true },
  });
  const jobIds = jobs.map((j) => j.id);
  const legacyFilePaths: string[] = [];

  if (jobIds.length > 0) {
    const assets = await tx.photoAsset.findMany({
      where: { jobId: { in: jobIds } },
      select: { id: true, filePath: true },
    });
    const assetIds = assets.map((a) => a.id);
    legacyFilePaths.push(...assets.map((a) => a.filePath));

    if (assetIds.length > 0) {
      const versions = await tx.photoVersion.findMany({
        where: { photoAssetId: { in: assetIds } },
        select: { filePath: true },
      });
      legacyFilePaths.push(...versions.map((v) => v.filePath));

      await tx.photoSelection.deleteMany({ where: { photoAssetId: { in: assetIds } } });
      await tx.photoVersion.updateMany({
        where: { photoAssetId: { in: assetIds } },
        data: { revisionRequestId: null },
      });
      await tx.photoVersion.deleteMany({ where: { photoAssetId: { in: assetIds } } });
      await tx.revisionRequest.deleteMany({ where: { photoAssetId: { in: assetIds } } });
      await tx.photoAsset.updateMany({
        where: { id: { in: assetIds } },
        data: { parentAssetId: null },
      });
      await tx.photoAsset.deleteMany({ where: { id: { in: assetIds } } });
    }

    await tx.gallery.deleteMany({ where: { jobId: { in: jobIds } } });
    await tx.jobAssignment.deleteMany({ where: { jobId: { in: jobIds } } });
    await tx.photographyJob.deleteMany({ where: { id: { in: jobIds } } });
  }

  const deletedBookings = await tx.booking.deleteMany({
    where: { id: { in: bookingIds } },
  });

  const otherRecords =
    deletedStatements.count +
    deletedQuotations.count +
    deletedContracts.count +
    deletedDeliveries.count +
    deletedFeedback.count +
    invoiceRes.deletedReceiptsCount +
    invoiceRes.deletedEventsCount;

  return {
    counts: {
      bookings: deletedBookings.count,
      appointments: appointmentsCount,
      statements: deletedStatements.count,
      quotations: deletedQuotations.count,
      contracts: deletedContracts.count,
      invoices: invoiceRes.deletedInvoicesCount,
      payments: invoiceRes.deletedPaymentsCount,
      paymentVerificationEvents: invoiceRes.deletedEventsCount,
      receipts: invoiceRes.deletedReceiptsCount,
      externalDeliveries: deletedDeliveries.count,
      feedback: deletedFeedback.count,
      otherRecords,
    },
    filePaths: [...invoiceRes.receiptFilePaths, ...legacyFilePaths],
  };
}

export async function getUserDeleteSummary(targetUserId: bigint) {
  const user = await prisma.user.findUnique({
    where: { id: targetUserId },
    include: { customerProfile: true },
  });
  if (!user) {
    throw AppError.notFound('User not found.', 'USER_NOT_FOUND');
  }

  const customerId = user.customerProfile?.id ?? null;

  const [bookings, notifications] = await Promise.all([
    customerId
      ? prisma.booking.findMany({
          where: { customerId },
          select: { id: true, requestedStartTime: true },
        })
      : Promise.resolve([]),
    prisma.notification.count({ where: { userId: user.id } }),
  ]);

  const bookingIds = bookings.map((b) => b.id);
  const appointments = bookings.filter((b) => b.requestedStartTime !== null).length;

  const [
    invoices,
    payments,
    statements,
    quotations,
    contracts,
    externalDeliveries,
    feedback,
  ] = await Promise.all([
    bookingIds.length > 0
      ? prisma.invoice.findMany({
          where: { bookingId: { in: bookingIds } },
          select: { id: true },
        })
      : Promise.resolve([]),
    customerId || bookingIds.length > 0
      ? prisma.payment.findMany({
          where: {
            OR: [
              ...(customerId ? [{ customerId }] : []),
              ...(bookingIds.length > 0 ? [{ invoice: { bookingId: { in: bookingIds } } }] : []),
            ],
          },
          select: { id: true },
        })
      : Promise.resolve([]),
    bookingIds.length > 0
      ? prisma.bookingStatement.count({ where: { bookingId: { in: bookingIds } } })
      : Promise.resolve(0),
    bookingIds.length > 0
      ? prisma.quotation.count({ where: { bookingId: { in: bookingIds } } })
      : Promise.resolve(0),
    bookingIds.length > 0
      ? prisma.contract.count({ where: { bookingId: { in: bookingIds } } })
      : Promise.resolve(0),
    customerId || bookingIds.length > 0
      ? prisma.externalDelivery.count({
          where: {
            OR: [
              ...(customerId ? [{ customerId }] : []),
              ...(bookingIds.length > 0 ? [{ bookingId: { in: bookingIds } }] : []),
            ],
          },
        })
      : Promise.resolve(0),
    customerId || bookingIds.length > 0
      ? prisma.feedback.count({
          where: {
            OR: [
              ...(customerId ? [{ customerId }] : []),
              ...(bookingIds.length > 0 ? [{ bookingId: { in: bookingIds } }] : []),
            ],
          },
        })
      : Promise.resolve(0),
  ]);

  const paymentIds = payments.map((p) => p.id);
  const [receipts, paymentVerificationEvents] =
    paymentIds.length > 0
      ? await Promise.all([
          prisma.paymentReceipt.count({ where: { paymentId: { in: paymentIds } } }),
          prisma.paymentVerificationEvent.count({ where: { paymentId: { in: paymentIds } } }),
        ])
      : [0, 0];

  const otherRecords =
    appointments +
    statements +
    quotations +
    contracts +
    externalDeliveries +
    feedback +
    receipts +
    paymentVerificationEvents +
    notifications;

  return {
    userId: user.id.toString(),
    fullName: user.fullName,
    phone: user.phone,
    email: user.email,
    role: user.role,
    counts: {
      bookings: bookings.length,
      appointments,
      invoices: invoices.length,
      payments: payments.length,
      statements,
      quotations,
      contracts,
      externalDeliveries,
      feedback,
      receipts,
      paymentVerificationEvents,
      notifications,
      otherRecords,
    },
  };
}

export async function getBookingDeleteSummary(bookingId: bigint) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      customer: { include: { user: { select: { fullName: true, phone: true } } } },
    },
  });
  if (!booking) {
    throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
  }

  const [invoices, statements, quotations, contracts, externalDeliveries, feedback] =
    await Promise.all([
      prisma.invoice.findMany({ where: { bookingId: booking.id }, select: { id: true } }),
      prisma.bookingStatement.count({ where: { bookingId: booking.id } }),
      prisma.quotation.count({ where: { bookingId: booking.id } }),
      prisma.contract.count({ where: { bookingId: booking.id } }),
      prisma.externalDelivery.count({ where: { bookingId: booking.id } }),
      prisma.feedback.count({ where: { bookingId: booking.id } }),
    ]);

  const invoiceIds = invoices.map((i) => i.id);
  const payments =
    invoiceIds.length > 0
      ? await prisma.payment.findMany({
          where: { invoiceId: { in: invoiceIds } },
          select: { id: true },
        })
      : [];
  const paymentIds = payments.map((p) => p.id);
  const [receipts, paymentVerificationEvents] =
    paymentIds.length > 0
      ? await Promise.all([
          prisma.paymentReceipt.count({ where: { paymentId: { in: paymentIds } } }),
          prisma.paymentVerificationEvent.count({ where: { paymentId: { in: paymentIds } } }),
        ])
      : [0, 0];

  const appointments = booking.requestedStartTime !== null ? 1 : 0;

  return {
    bookingId: booking.id.toString(),
    bookingNumber: booking.bookingNumber,
    status: booking.status,
    customerName: booking.customer.user.fullName,
    customerPhone: booking.customer.user.phone,
    counts: {
      appointments,
      invoices: invoices.length,
      payments: payments.length,
      receipts,
      paymentVerificationEvents,
      statements,
      quotations,
      contracts,
      externalDeliveries,
      feedback,
    },
  };
}

export async function getInvoiceDeleteSummary(invoiceId: bigint) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    select: { id: true, invoiceNumber: true, status: true, totalAmount: true, currencyCode: true },
  });
  if (!invoice) {
    throw AppError.notFound('Invoice not found.', 'INVOICE_NOT_FOUND');
  }

  const payments = await prisma.payment.findMany({
    where: { invoiceId: invoice.id },
    select: { id: true },
  });
  const paymentIds = payments.map((p) => p.id);
  const [receipts, paymentVerificationEvents] =
    paymentIds.length > 0
      ? await Promise.all([
          prisma.paymentReceipt.count({ where: { paymentId: { in: paymentIds } } }),
          prisma.paymentVerificationEvent.count({ where: { paymentId: { in: paymentIds } } }),
        ])
      : [0, 0];

  return {
    invoiceId: invoice.id.toString(),
    invoiceNumber: invoice.invoiceNumber,
    status: invoice.status,
    totalAmount: invoice.totalAmount.toString(),
    currencyCode: invoice.currencyCode,
    counts: {
      payments: payments.length,
      receipts,
      paymentVerificationEvents,
    },
  };
}

export async function getPaymentDeleteSummary(paymentId: bigint) {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: { invoice: { select: { invoiceNumber: true } } },
  });
  if (!payment) {
    throw AppError.notFound('Payment record not found.', 'PAYMENT_NOT_FOUND');
  }

  const [receipts, paymentVerificationEvents] = await Promise.all([
    prisma.paymentReceipt.count({ where: { paymentId: payment.id } }),
    prisma.paymentVerificationEvent.count({ where: { paymentId: payment.id } }),
  ]);

  return {
    paymentId: payment.id.toString(),
    transactionReference: payment.transactionReference,
    invoiceNumber: payment.invoice.invoiceNumber,
    status: payment.status,
    amount: payment.amount.toString(),
    currencyCode: payment.currencyCode,
    counts: {
      receipts,
      paymentVerificationEvents,
    },
  };
}

export async function getServiceDeleteSummary(serviceId: bigint) {
  const service = await prisma.service.findUnique({
    where: { id: serviceId },
    select: { id: true, name: true },
  });
  if (!service) {
    throw AppError.notFound('Service not found.', 'SERVICE_NOT_FOUND');
  }

  const [packages, bookings] = await Promise.all([
    prisma.servicePackage.count({ where: { serviceId: service.id } }),
    prisma.booking.findMany({
      where: {
        OR: [{ serviceId: service.id }, { package: { serviceId: service.id } }],
      },
      select: { id: true },
    }),
  ]);
  const bookingIds = bookings.map((b) => b.id);
  const invoices =
    bookingIds.length > 0
      ? await prisma.invoice.findMany({
          where: { bookingId: { in: bookingIds } },
          select: { id: true },
        })
      : [];
  const invoiceIds = invoices.map((i) => i.id);
  const payments =
    invoiceIds.length > 0
      ? await prisma.payment.count({ where: { invoiceId: { in: invoiceIds } } })
      : 0;

  return {
    serviceId: service.id.toString(),
    name: service.name,
    counts: {
      packages,
      bookings: bookings.length,
      invoices: invoices.length,
      payments,
    },
  };
}

export async function getPackageDeleteSummary(packageId: bigint) {
  const pkg = await prisma.servicePackage.findUnique({
    where: { id: packageId },
    include: { service: { select: { name: true } } },
  });
  if (!pkg) {
    throw AppError.notFound('Package not found.', 'PACKAGE_NOT_FOUND');
  }

  const linkedBookings = await prisma.booking.count({
    where: { packageId: pkg.id },
  });

  return {
    packageId: pkg.id.toString(),
    name: pkg.name,
    serviceName: pkg.service.name,
    counts: {
      linkedBookings,
    },
  };
}
