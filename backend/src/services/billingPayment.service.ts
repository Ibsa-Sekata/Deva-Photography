import {
  BookingStatus,
  InvoiceStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  VerificationDecision,
} from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { generateReferenceCode } from '../utils/refCode';
import { serializeData } from '../utils/serializer';
import { removePrivateFile, saveValidatedReceiptFile } from '../utils/upload';
import {
  CreateInvoiceInput,
  CreatePaymentClaimInput,
  ListAdminPaymentsQuery,
  ListInvoicesQuery,
  VerifyPaymentInput,
} from '../validators/billingPayment.validator';
import { recordAuditLog } from './audit.service';
import {
  notifyActiveAdmins,
  requireCustomerProfileId,
  safeDispatchNotifications,
} from './domainHelpers';

const invoiceInclude = {
  booking: {
    select: {
      id: true,
      bookingNumber: true,
      customerId: true,
      status: true,
      bookingType: true,
    },
  },
  payments: {
    include: {
      receipts: { orderBy: { uploadedAt: 'desc' as const } },
      verificationEvents: { orderBy: { eventAt: 'desc' as const } },
    },
    orderBy: { createdAt: 'desc' as const },
  },
};

export async function createInvoiceForBooking(input: {
  adminUserId: bigint;
  bookingId: bigint;
  data: CreateInvoiceInput;
  ipAddress?: string;
}) {
  const created = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      include: {
        customer: true,
        package: true,
        quotations: {
          where: { status: 'ACCEPTED' },
          orderBy: { versionNumber: 'desc' },
          take: 1,
        },
      },
    });

    if (!booking) {
      throw AppError.notFound('Booking not found.', 'BOOKING_NOT_FOUND');
    }

    const settings = await tx.studioSetting.findFirst({ orderBy: { id: 'asc' } });
    const currencyCode = settings?.currencyCode ?? 'ETB';

    let subtotal: Prisma.Decimal;
    let discountAmount = new Prisma.Decimal(input.data.discountAmount.toFixed(2));
    let taxAmount = new Prisma.Decimal(input.data.taxAmount.toFixed(2));

    if (input.data.subtotal !== undefined) {
      subtotal = new Prisma.Decimal(input.data.subtotal.toFixed(2));
    } else if (booking.quotations.length > 0) {
      const acceptedQuote = booking.quotations[0];
      subtotal = acceptedQuote.subtotal;
      discountAmount = acceptedQuote.discountAmount;
      taxAmount = acceptedQuote.taxAmount;
    } else if (booking.package) {
      subtotal = booking.package.price;
    } else {
      throw AppError.badRequest(
        'Invoice subtotal is required when no package or accepted quotation is present.',
        'INVOICE_SUBTOTAL_REQUIRED'
      );
    }

    const totalAmount = subtotal.minus(discountAmount).plus(taxAmount).toDecimalPlaces(2);
    if (totalAmount.lt(0)) {
      throw AppError.badRequest(
        'Invoice total amount cannot be negative.',
        'INVALID_INVOICE_TOTAL'
      );
    }

    const status = input.data.issueImmediately
      ? InvoiceStatus.ISSUED
      : InvoiceStatus.DRAFT;

    const invoice = await tx.invoice.create({
      data: {
        bookingId: booking.id,
        invoiceNumber: generateReferenceCode('INV'),
        subtotal,
        discountAmount,
        taxAmount,
        totalAmount,
        amountPaid: new Prisma.Decimal(0),
        balanceDue: totalAmount,
        currencyCode,
        dueDate: input.data.dueDate
          ? new Date(`${input.data.dueDate}T00:00:00.000Z`)
          : null,
        status,
        issuedBy: input.adminUserId,
      },
      include: invoiceInclude,
    });

    if (
      input.data.issueImmediately &&
      (booking.status === BookingStatus.APPROVED ||
        booking.status === BookingStatus.QUOTATION_ACCEPTED ||
        booking.status === BookingStatus.AWAITING_CONTRACT)
    ) {
      await tx.booking.update({
        where: { id: booking.id },
        data: { status: BookingStatus.AWAITING_PAYMENT },
      });
    }

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'INVOICE_CREATED',
      entityType: 'invoices',
      entityId: invoice.id,
      newValues: {
        bookingId: booking.id,
        invoiceNumber: invoice.invoiceNumber,
        totalAmount: invoice.totalAmount,
        status: invoice.status,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return {
      invoice,
      customerUserId: booking.customer.userId,
    };
  });

  if (input.data.issueImmediately) {
    await safeDispatchNotifications([
      {
        userId: created.customerUserId,
        title: `Invoice ${created.invoice.invoiceNumber} Issued`,
        message: `Invoice ${created.invoice.invoiceNumber} for ${created.invoice.totalAmount.toFixed(2)} ${created.invoice.currencyCode} is ready for bank transfer payment.`,
        type: 'PAYMENT',
        relatedEntityType: 'invoices',
        relatedEntityId: created.invoice.id,
        eventKey: `INVOICE_ISSUED:${created.invoice.id}`,
      },
    ]);
  }

  return serializeData(created.invoice);
}

export async function listCustomerInvoices(userId: bigint, query: ListInvoicesQuery) {
  const customerId = await requireCustomerProfileId(userId);
  const where: Prisma.InvoiceWhereInput = {
    booking: { customerId },
    status: query.status ?? { not: InvoiceStatus.DRAFT },
  };

  const skip = (query.page - 1) * query.pageSize;
  const [items, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      include: invoiceInclude,
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.pageSize,
    }),
    prisma.invoice.count({ where }),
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

export async function getCustomerInvoiceById(userId: bigint, invoiceId: bigint) {
  const customerId = await requireCustomerProfileId(userId);
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: invoiceInclude,
  });

  if (!invoice) {
    throw AppError.notFound('Invoice not found.', 'INVOICE_NOT_FOUND');
  }
  if (invoice.booking.customerId !== customerId) {
    throw AppError.forbidden('You do not have access to this invoice.', 'FORBIDDEN');
  }
  if (invoice.status === InvoiceStatus.DRAFT) {
    throw AppError.notFound('Invoice not found.', 'INVOICE_NOT_FOUND');
  }

  return serializeData(invoice);
}

export async function listAdminInvoices(query: ListInvoicesQuery) {
  const where: Prisma.InvoiceWhereInput = {
    ...(query.status && { status: query.status }),
  };

  const skip = (query.page - 1) * query.pageSize;
  const [items, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      include: invoiceInclude,
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.pageSize,
    }),
    prisma.invoice.count({ where }),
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

export async function getAdminInvoiceById(invoiceId: bigint) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: invoiceInclude,
  });
  if (!invoice) {
    throw AppError.notFound('Invoice not found.', 'INVOICE_NOT_FOUND');
  }
  return serializeData(invoice);
}

export async function submitPaymentClaim(input: {
  userId: bigint;
  invoiceId: bigint;
  data: CreatePaymentClaimInput;
  file?: Express.Multer.File;
  ipAddress?: string;
}) {
  const customerId = await requireCustomerProfileId(input.userId);

  const invoice = await prisma.invoice.findUnique({
    where: { id: input.invoiceId },
    include: { booking: true },
  });
  if (!invoice) {
    throw AppError.notFound('Invoice not found.', 'INVOICE_NOT_FOUND');
  }
  if (invoice.booking.customerId !== customerId) {
    throw AppError.forbidden('You do not have access to this invoice.', 'FORBIDDEN');
  }

  const payableStatuses = new Set<InvoiceStatus>([
    InvoiceStatus.ISSUED,
    InvoiceStatus.PARTIALLY_PAID,
    InvoiceStatus.OVERDUE,
  ]);
  if (!payableStatuses.has(invoice.status) || invoice.balanceDue.lte(0)) {
    throw AppError.badRequest(
      'This invoice is not open for payment submissions.',
      'INVOICE_NOT_PAYABLE'
    );
  }

  const claimedAmount = new Prisma.Decimal(input.data.amount.toFixed(2));
  if (claimedAmount.gt(invoice.balanceDue)) {
    throw AppError.badRequest(
      `Payment amount cannot exceed remaining balance due (${invoice.balanceDue.toFixed(2)}).`,
      'AMOUNT_EXCEEDS_BALANCE'
    );
  }

  const duplicateRef = await prisma.payment.findUnique({
    where: {
      bankName_transactionReference: {
        bankName: input.data.bankName,
        transactionReference: input.data.transactionReference,
      },
    },
    select: { id: true },
  });
  if (duplicateRef) {
    throw AppError.conflict(
      'A payment submission with this bank name and transaction reference already exists.',
      'DUPLICATE_TRANSACTION_REFERENCE'
    );
  }

  let savedReceipt: Awaited<ReturnType<typeof saveValidatedReceiptFile>> | null = null;
  let duplicateReceiptDetected = false;

  if (input.file) {
    const settings = await prisma.studioSetting.findFirst({ orderBy: { id: 'asc' } });
    savedReceipt = await saveValidatedReceiptFile({
      file: input.file,
      maxSizeMb: settings?.maxReceiptSizeMb ?? 10,
      acceptedFormats: settings?.acceptedReceiptFormats ?? ['JPG', 'PNG', 'PDF'],
    });

    const hashMatch = await prisma.paymentReceipt.findFirst({
      where: { fileHash: savedReceipt.fileHash },
      select: { id: true, paymentId: true },
    });
    duplicateReceiptDetected = Boolean(hashMatch);
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      // Receipt upload NEVER marks payment as APPROVED
      const initialStatus = savedReceipt
        ? PaymentStatus.UNDER_VERIFICATION
        : PaymentStatus.PENDING_RECEIPT;

      const payment = await tx.payment.create({
        data: {
          invoiceId: invoice.id,
          customerId,
          amount: claimedAmount,
          currencyCode: invoice.currencyCode,
          paymentMethod: PaymentMethod.BANK_TRANSFER,
          bankName: input.data.bankName,
          transactionReference: input.data.transactionReference,
          transferDate: new Date(`${input.data.transferDate}T00:00:00.000Z`),
          status: initialStatus,
          submittedAt: savedReceipt ? new Date() : null,
          ...(savedReceipt && {
            receipts: {
              create: {
                filePath: savedReceipt.relativePath,
                originalFilename: savedReceipt.originalFilename,
                mimeType: savedReceipt.mimeType,
                fileSizeBytes: savedReceipt.fileSizeBytes,
                fileHash: savedReceipt.fileHash,
                uploadedBy: input.userId,
                isCurrent: true,
              },
            },
          }),
        },
        include: {
          receipts: true,
          verificationEvents: true,
        },
      });

      await recordAuditLog({
        userId: input.userId,
        action: savedReceipt ? 'PAYMENT_SUBMITTED_WITH_RECEIPT' : 'PAYMENT_CLAIM_CREATED',
        entityType: 'payments',
        entityId: payment.id,
        newValues: {
          invoiceId: invoice.id,
          amount: payment.amount,
          bankName: payment.bankName,
          transactionReference: payment.transactionReference,
          status: payment.status,
          duplicateReceiptDetected,
        },
        ipAddress: input.ipAddress,
        tx,
      });

      return payment;
    });

    if (created.status === PaymentStatus.UNDER_VERIFICATION) {
      await safeDispatchNotifications([
        {
          userId: input.userId,
          title: `Payment Receipt Submitted`,
          message: `Your receipt for invoice ${invoice.invoiceNumber} (${claimedAmount.toFixed(2)} ${invoice.currencyCode}) is awaiting Admin verification.`,
          type: 'PAYMENT',
          relatedEntityType: 'payments',
          relatedEntityId: created.id,
          eventKey: `PAYMENT_SUBMITTED:${created.id}:1`,
        },
      ]);
      await notifyActiveAdmins({
        title: `Receipt Awaiting Verification`,
        message: `A bank-transfer receipt (${claimedAmount.toFixed(2)} ${invoice.currencyCode}) for invoice ${invoice.invoiceNumber} is awaiting manual verification.`,
        type: 'PAYMENT',
        relatedEntityType: 'payments',
        relatedEntityId: created.id,
        eventKey: `ADMIN_PAYMENT_AWAITING:${created.id}:1`,
      });
    }

    return serializeData({
      payment: created,
      duplicateReceiptWarning: duplicateReceiptDetected,
    });
  } catch (err) {
    if (savedReceipt) {
      await removePrivateFile(savedReceipt.relativePath);
    }
    throw err;
  }
}

export async function uploadPaymentReceipt(input: {
  userId: bigint;
  paymentId: bigint;
  file?: Express.Multer.File;
  ipAddress?: string;
}) {
  if (!input.file) {
    throw AppError.badRequest('Receipt file is required.', 'RECEIPT_FILE_REQUIRED');
  }

  const customerId = await requireCustomerProfileId(input.userId);
  const payment = await prisma.payment.findUnique({
    where: { id: input.paymentId },
    include: { invoice: { select: { invoiceNumber: true } } },
  });

  if (!payment) {
    throw AppError.notFound('Payment record not found.', 'PAYMENT_NOT_FOUND');
  }
  if (payment.customerId !== customerId) {
    throw AppError.forbidden('You do not have access to this payment.', 'FORBIDDEN');
  }

  if (
    payment.status !== PaymentStatus.PENDING_RECEIPT &&
    payment.status !== PaymentStatus.REQUEST_RESUBMISSION
  ) {
    throw AppError.badRequest(
      'Receipts can only be uploaded for payments awaiting receipt or resubmission.',
      'INVALID_PAYMENT_STATUS'
    );
  }

  const settings = await prisma.studioSetting.findFirst({ orderBy: { id: 'asc' } });
  const savedReceipt = await saveValidatedReceiptFile({
    file: input.file,
    maxSizeMb: settings?.maxReceiptSizeMb ?? 10,
    acceptedFormats: settings?.acceptedReceiptFormats ?? ['JPG', 'PNG', 'PDF'],
  });

  const hashMatch = await prisma.paymentReceipt.findFirst({
    where: { fileHash: savedReceipt.fileHash },
    select: { id: true },
  });
  const duplicateReceiptDetected = Boolean(hashMatch);

  try {
    const updated = await prisma.$transaction(async (tx) => {
      await tx.paymentReceipt.updateMany({
        where: { paymentId: payment.id, isCurrent: true },
        data: { isCurrent: false },
      });

      await tx.paymentReceipt.create({
        data: {
          paymentId: payment.id,
          filePath: savedReceipt.relativePath,
          originalFilename: savedReceipt.originalFilename,
          mimeType: savedReceipt.mimeType,
          fileSizeBytes: savedReceipt.fileSizeBytes,
          fileHash: savedReceipt.fileHash,
          uploadedBy: input.userId,
          isCurrent: true,
        },
      });

      // Uploading a receipt sets UNDER_VERIFICATION — NEVER APPROVED
      const savedPayment = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.UNDER_VERIFICATION,
          submittedAt: new Date(),
        },
        include: {
          receipts: { orderBy: { uploadedAt: 'desc' } },
          verificationEvents: { orderBy: { eventAt: 'desc' } },
        },
      });

      await recordAuditLog({
        userId: input.userId,
        action: 'PAYMENT_RECEIPT_UPLOADED',
        entityType: 'payments',
        entityId: payment.id,
        oldValues: { status: payment.status },
        newValues: {
          status: savedPayment.status,
          duplicateReceiptDetected,
        },
        ipAddress: input.ipAddress,
        tx,
      });

      return savedPayment;
    });

    const receiptVersion = updated.receipts.length;
    await safeDispatchNotifications([
      {
        userId: input.userId,
        title: `Payment Receipt Submitted`,
        message: `Your updated transfer receipt for invoice ${payment.invoice.invoiceNumber} is awaiting Admin verification.`,
        type: 'PAYMENT',
        relatedEntityType: 'payments',
        relatedEntityId: updated.id,
        eventKey: `PAYMENT_SUBMITTED:${updated.id}:${receiptVersion}`,
      },
    ]);
    await notifyActiveAdmins({
      title: `Updated Receipt Awaiting Verification`,
      message: `A resubmitted bank-transfer receipt for invoice ${payment.invoice.invoiceNumber} is awaiting manual verification.`,
      type: 'PAYMENT',
      relatedEntityType: 'payments',
      relatedEntityId: updated.id,
      eventKey: `ADMIN_PAYMENT_AWAITING:${updated.id}:${receiptVersion}`,
    });

    return serializeData({
      payment: updated,
      duplicateReceiptWarning: duplicateReceiptDetected,
    });
  } catch (err) {
    await removePrivateFile(savedReceipt.relativePath);
    throw err;
  }
}

export async function listAdminPayments(query: ListAdminPaymentsQuery) {
  const where: Prisma.PaymentWhereInput = {
    ...(query.status && { status: query.status }),
  };

  const skip = (query.page - 1) * query.pageSize;
  const [items, total] = await Promise.all([
    prisma.payment.findMany({
      where,
      include: {
        invoice: {
          select: {
            id: true,
            invoiceNumber: true,
            totalAmount: true,
            amountPaid: true,
            balanceDue: true,
            status: true,
            bookingId: true,
          },
        },
        customer: {
          include: {
            user: { select: { id: true, fullName: true, email: true, phone: true } },
          },
        },
        receipts: { orderBy: { uploadedAt: 'desc' } },
        verificationEvents: { orderBy: { eventAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.pageSize,
    }),
    prisma.payment.count({ where }),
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

export async function verifyPaymentByAdmin(input: {
  adminUserId: bigint;
  paymentId: bigint;
  data: VerifyPaymentInput;
  ipAddress?: string;
}) {
  const result = await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({
      where: { id: input.paymentId },
      include: {
        receipts: { where: { isCurrent: true } },
        customer: true,
      },
    });

    if (!payment) {
      throw AppError.notFound('Payment record not found.', 'PAYMENT_NOT_FOUND');
    }

    // Lock the parent invoice row with FOR UPDATE to prevent concurrent balance race conditions
    await tx.$queryRaw`SELECT id FROM "invoices" WHERE id = ${payment.invoiceId} FOR UPDATE`;

    const lockedPayment = await tx.payment.findUnique({
      where: { id: payment.id },
      include: {
        receipts: { where: { isCurrent: true } },
        invoice: { include: { booking: true } },
      },
    });

    if (!lockedPayment) {
      throw AppError.notFound('Payment record not found.', 'PAYMENT_NOT_FOUND');
    }

    if (lockedPayment.status !== PaymentStatus.UNDER_VERIFICATION) {
      throw AppError.conflict(
        `Payment cannot be verified in its current status (${lockedPayment.status}).`,
        'INVALID_PAYMENT_STATE'
      );
    }

    if (
      input.data.decision === VerificationDecision.APPROVED &&
      lockedPayment.receipts.length === 0
    ) {
      throw AppError.badRequest(
        'Cannot approve payment without a current uploaded receipt.',
        'RECEIPT_REQUIRED'
      );
    }

    const nextPaymentStatus =
      input.data.decision === VerificationDecision.APPROVED
        ? PaymentStatus.APPROVED
        : input.data.decision === VerificationDecision.REJECTED
          ? PaymentStatus.REJECTED
          : PaymentStatus.REQUEST_RESUBMISSION;

    await tx.paymentVerificationEvent.create({
      data: {
        paymentId: lockedPayment.id,
        adminUserId: input.adminUserId,
        decision: input.data.decision,
        notes: input.data.notes ?? null,
        bankChecked: input.data.bankChecked,
      },
    });

    const updatedPayment = await tx.payment.update({
      where: { id: lockedPayment.id },
      data: {
        status: nextPaymentStatus,
        verifiedBy: input.adminUserId,
        verifiedAt: new Date(),
        rejectionReason:
          input.data.decision === VerificationDecision.APPROVED
            ? null
            : input.data.notes ?? null,
      },
      include: {
        receipts: { orderBy: { uploadedAt: 'desc' } },
        verificationEvents: { orderBy: { eventAt: 'desc' } },
      },
    });

    let updatedInvoice = lockedPayment.invoice;

    if (input.data.decision === VerificationDecision.APPROVED) {
      // Recalculate invoice paid total strictly from APPROVED payments inside transaction
      const agg = await tx.payment.aggregate({
        where: {
          invoiceId: lockedPayment.invoiceId,
          status: PaymentStatus.APPROVED,
        },
        _sum: { amount: true },
      });

      const amountPaid = (agg._sum.amount ?? new Prisma.Decimal(0)).toDecimalPlaces(2);
      const balanceDue = Prisma.Decimal.max(
        new Prisma.Decimal(0),
        lockedPayment.invoice.totalAmount.minus(amountPaid)
      ).toDecimalPlaces(2);

      const nextInvoiceStatus = balanceDue.lte(0)
        ? InvoiceStatus.PAID
        : InvoiceStatus.PARTIALLY_PAID;

      updatedInvoice = await tx.invoice.update({
        where: { id: lockedPayment.invoiceId },
        data: {
          amountPaid,
          balanceDue,
          status: nextInvoiceStatus,
        },
        include: { booking: true },
      });

      if (
        lockedPayment.invoice.booking.status === BookingStatus.AWAITING_PAYMENT &&
        amountPaid.gt(0) &&
        balanceDue.gt(0)
      ) {
        await tx.booking.update({
          where: { id: lockedPayment.invoice.bookingId },
          data: { status: BookingStatus.PARTIALLY_PAID },
        });
      }
    }

    await recordAuditLog({
      userId: input.adminUserId,
      action: `PAYMENT_${input.data.decision}`,
      entityType: 'payments',
      entityId: lockedPayment.id,
      oldValues: {
        status: lockedPayment.status,
        invoiceAmountPaid: lockedPayment.invoice.amountPaid,
        invoiceBalanceDue: lockedPayment.invoice.balanceDue,
      },
      newValues: {
        status: updatedPayment.status,
        bankChecked: input.data.bankChecked,
        notes: input.data.notes ?? null,
        invoiceAmountPaid: updatedInvoice.amountPaid,
        invoiceBalanceDue: updatedInvoice.balanceDue,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return {
      payment: updatedPayment,
      invoice: updatedInvoice,
      customerUserId: payment.customer.userId,
      invoiceNumber: lockedPayment.invoice.invoiceNumber,
    };
  });

  await safeDispatchNotifications([
    {
      userId: result.customerUserId,
      title: `Payment ${result.payment.status}`,
      message:
        input.data.decision === VerificationDecision.APPROVED
          ? `Your bank transfer of ${result.payment.amount.toFixed(2)} ${result.payment.currencyCode} has been verified and applied to invoice ${result.invoiceNumber}.`
          : `Your payment submission for invoice ${result.invoiceNumber} status is ${result.payment.status}${input.data.notes ? `: ${input.data.notes}` : '.'}`,
      type: 'PAYMENT',
      relatedEntityType: 'payments',
      relatedEntityId: result.payment.id,
      eventKey: `PAYMENT_VERIFIED:${result.payment.id}:${result.payment.status}:${result.payment.updatedAt.getTime()}`,
    },
  ]);

  return serializeData({
    payment: result.payment,
    invoice: result.invoice,
  });
}

export async function getAuthorizedReceiptForDownload(input: {
  userId: bigint;
  role: string;
  paymentId: bigint;
  receiptId: bigint;
}) {
  if (input.role !== 'ADMIN' && input.role !== 'CUSTOMER') {
    throw AppError.forbidden('You do not have permission to access payment receipts.', 'FORBIDDEN');
  }

  const receipt = await prisma.paymentReceipt.findFirst({
    where: {
      id: input.receiptId,
      paymentId: input.paymentId,
    },
    include: {
      payment: {
        select: { customerId: true },
      },
    },
  });

  if (!receipt) {
    throw AppError.notFound('Receipt not found.', 'RECEIPT_NOT_FOUND');
  }

  if (input.role === 'CUSTOMER') {
    const customerId = await requireCustomerProfileId(input.userId);
    if (receipt.payment.customerId !== customerId) {
      throw AppError.forbidden('You do not have access to this receipt.', 'FORBIDDEN');
    }
  }

  return {
    relativePath: receipt.filePath,
    mimeType: receipt.mimeType,
    originalFilename: receipt.originalFilename,
  };
}
