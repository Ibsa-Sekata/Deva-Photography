import { ExpenseStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { serializeData } from '../utils/serializer';
import { removePrivateFile, saveValidatedReceiptFile } from '../utils/upload';
import {
  CreateExpenseInput,
  ListExpensesQuery,
  UpdateExpenseInput,
  VoidExpenseInput,
} from '../validators/expense.validator';
import { recordAuditLog } from './audit.service';

const expenseInclude = {
  recordedByUser: {
    select: { id: true, fullName: true, email: true },
  },
  voidedByUser: {
    select: { id: true, fullName: true, email: true },
  },
};

function parseDateOnly(yyyyMmDd: string): Date {
  return new Date(`${yyyyMmDd}T00:00:00.000Z`);
}

function getCurrentUtcMonthRange(): { start: Date; end: Date } {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));
  return { start, end };
}

export async function createExpense(input: {
  adminUserId: bigint;
  data: CreateExpenseInput;
  file?: Express.Multer.File;
  ipAddress?: string;
}) {
  const settings = await prisma.studioSetting.findFirst({ orderBy: { id: 'asc' } });
  const currencyCode = settings?.currencyCode ?? 'ETB';

  let savedReceipt: Awaited<ReturnType<typeof saveValidatedReceiptFile>> | null = null;
  if (input.file) {
    savedReceipt = await saveValidatedReceiptFile({
      file: input.file,
      maxSizeMb: settings?.maxReceiptSizeMb ?? 10,
      acceptedFormats: settings?.acceptedReceiptFormats ?? ['JPG', 'PNG', 'PDF'],
      subDir: 'expense-receipts',
    });
  }

  const decimalAmount = new Prisma.Decimal(input.data.amount.toFixed(2));

  try {
    const created = await prisma.$transaction(async (tx) => {
      const expense = await tx.expense.create({
        data: {
          title: input.data.title,
          description: input.data.description ?? null,
          category: input.data.category,
          amount: decimalAmount,
          currencyCode,
          expenseDate: parseDateOnly(input.data.expenseDate),
          paymentMethod: input.data.paymentMethod,
          referenceNumber: input.data.referenceNumber ?? null,
          vendor: input.data.vendor ?? null,
          status: ExpenseStatus.ACTIVE,
          recordedBy: input.adminUserId,
          ...(savedReceipt && {
            receiptFilePath: savedReceipt.relativePath,
            receiptOriginalFilename: savedReceipt.originalFilename,
            receiptMimeType: savedReceipt.mimeType,
          }),
        },
        include: expenseInclude,
      });

      await recordAuditLog({
        userId: input.adminUserId,
        action: 'EXPENSE_CREATED',
        entityType: 'expenses',
        entityId: expense.id,
        newValues: {
          title: expense.title,
          category: expense.category,
          amount: expense.amount,
          currencyCode: expense.currencyCode,
          expenseDate: input.data.expenseDate,
          paymentMethod: expense.paymentMethod,
          vendor: expense.vendor,
        },
        ipAddress: input.ipAddress,
        tx,
      });

      return expense;
    });

    return serializeData(created);
  } catch (err) {
    if (savedReceipt) {
      await removePrivateFile(savedReceipt.relativePath);
    }
    throw err;
  }
}

export async function listExpenses(query: ListExpensesQuery) {
  const search = query.search?.trim();

  const where: Prisma.ExpenseWhereInput = {
    ...(query.category && { category: query.category }),
    ...(query.paymentMethod && { paymentMethod: query.paymentMethod }),
    ...(query.status && { status: query.status }),
    ...((query.fromDate || query.toDate) && {
      expenseDate: {
        ...(query.fromDate && { gte: parseDateOnly(query.fromDate) }),
        ...(query.toDate && { lte: parseDateOnly(query.toDate) }),
      },
    }),
    ...(search && {
      OR: [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { vendor: { contains: search, mode: 'insensitive' } },
        { referenceNumber: { contains: search, mode: 'insensitive' } },
      ],
    }),
  };

  const skip = (query.page - 1) * query.pageSize;
  const { start: monthStart, end: monthEnd } = getCurrentUtcMonthRange();

  const [
    items,
    total,
    settings,
    activeAgg,
    monthAgg,
    voidedCount,
    groupedByCategory,
    recentExpenses,
  ] = await Promise.all([
    prisma.expense.findMany({
      where,
      include: expenseInclude,
      orderBy: [{ expenseDate: 'desc' }, { createdAt: 'desc' }],
      skip,
      take: query.pageSize,
    }),
    prisma.expense.count({ where }),
    prisma.studioSetting.findFirst({
      orderBy: { id: 'asc' },
      select: { currencyCode: true },
    }),
    prisma.expense.aggregate({
      where: { status: ExpenseStatus.ACTIVE },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.expense.aggregate({
      where: {
        status: ExpenseStatus.ACTIVE,
        expenseDate: { gte: monthStart, lte: monthEnd },
      },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.expense.count({ where: { status: ExpenseStatus.VOIDED } }),
    prisma.expense.groupBy({
      by: ['category'],
      where: { status: ExpenseStatus.ACTIVE },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.expense.findMany({
      where: { status: ExpenseStatus.ACTIVE },
      include: expenseInclude,
      orderBy: [{ expenseDate: 'desc' }, { createdAt: 'desc' }],
      take: 5,
    }),
  ]);

  const categoryBreakdown = groupedByCategory
    .map((row) => ({
      category: row.category,
      totalAmount: row._sum.amount ?? new Prisma.Decimal(0),
      count: row._count._all,
    }))
    .sort((a, b) => Number(b.totalAmount) - Number(a.totalAmount));

  return serializeData({
    items,
    stats: {
      currencyCode: settings?.currencyCode ?? 'ETB',
      totalActiveAmount: activeAgg._sum.amount ?? new Prisma.Decimal(0),
      totalActiveCount: activeAgg._count._all,
      currentMonthAmount: monthAgg._sum.amount ?? new Prisma.Decimal(0),
      currentMonthCount: monthAgg._count._all,
      voidedCount,
      categoryBreakdown,
      recentExpenses,
    },
    pagination: {
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.ceil(total / query.pageSize) || 1,
    },
  });
}

export async function getExpenseById(expenseId: bigint) {
  const expense = await prisma.expense.findUnique({
    where: { id: expenseId },
    include: expenseInclude,
  });
  if (!expense) {
    throw AppError.notFound('Expense record not found.', 'EXPENSE_NOT_FOUND');
  }
  return serializeData(expense);
}

export async function updateExpense(input: {
  adminUserId: bigint;
  expenseId: bigint;
  data: UpdateExpenseInput;
  file?: Express.Multer.File;
  ipAddress?: string;
}) {
  const existing = await prisma.expense.findUnique({
    where: { id: input.expenseId },
  });
  if (!existing) {
    throw AppError.notFound('Expense record not found.', 'EXPENSE_NOT_FOUND');
  }
  if (existing.status === ExpenseStatus.VOIDED) {
    throw AppError.badRequest(
      'Voided expenses cannot be edited to preserve financial audit integrity.',
      'EXPENSE_VOIDED_LOCKED'
    );
  }

  let savedReceipt: Awaited<ReturnType<typeof saveValidatedReceiptFile>> | null = null;
  if (input.file) {
    const settings = await prisma.studioSetting.findFirst({ orderBy: { id: 'asc' } });
    savedReceipt = await saveValidatedReceiptFile({
      file: input.file,
      maxSizeMb: settings?.maxReceiptSizeMb ?? 10,
      acceptedFormats: settings?.acceptedReceiptFormats ?? ['JPG', 'PNG', 'PDF'],
      subDir: 'expense-receipts',
    });
  }

  const previousReceiptPath = existing.receiptFilePath;

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.expense.update({
        where: { id: existing.id },
        data: {
          ...(input.data.title !== undefined && { title: input.data.title }),
          ...(input.data.description !== undefined && { description: input.data.description }),
          ...(input.data.category !== undefined && { category: input.data.category }),
          ...(input.data.amount !== undefined && {
            amount: new Prisma.Decimal(input.data.amount.toFixed(2)),
          }),
          ...(input.data.expenseDate !== undefined && {
            expenseDate: parseDateOnly(input.data.expenseDate),
          }),
          ...(input.data.paymentMethod !== undefined && {
            paymentMethod: input.data.paymentMethod,
          }),
          ...(input.data.referenceNumber !== undefined && {
            referenceNumber: input.data.referenceNumber,
          }),
          ...(input.data.vendor !== undefined && { vendor: input.data.vendor }),
          ...(savedReceipt && {
            receiptFilePath: savedReceipt.relativePath,
            receiptOriginalFilename: savedReceipt.originalFilename,
            receiptMimeType: savedReceipt.mimeType,
          }),
        },
        include: expenseInclude,
      });

      await recordAuditLog({
        userId: input.adminUserId,
        action: 'EXPENSE_UPDATED',
        entityType: 'expenses',
        entityId: saved.id,
        oldValues: {
          title: existing.title,
          category: existing.category,
          amount: existing.amount,
          expenseDate: existing.expenseDate,
          paymentMethod: existing.paymentMethod,
        },
        newValues: {
          title: saved.title,
          category: saved.category,
          amount: saved.amount,
          expenseDate: saved.expenseDate,
          paymentMethod: saved.paymentMethod,
          receiptReplaced: Boolean(savedReceipt),
        },
        ipAddress: input.ipAddress,
        tx,
      });

      return saved;
    });

    if (savedReceipt && previousReceiptPath) {
      await removePrivateFile(previousReceiptPath);
    }

    return serializeData(updated);
  } catch (err) {
    if (savedReceipt) {
      await removePrivateFile(savedReceipt.relativePath);
    }
    throw err;
  }
}

export async function voidExpense(input: {
  adminUserId: bigint;
  expenseId: bigint;
  data: VoidExpenseInput;
  ipAddress?: string;
}) {
  const saved = await prisma.$transaction(async (tx) => {
    const existing = await tx.expense.findUnique({
      where: { id: input.expenseId },
    });
    if (!existing) {
      throw AppError.notFound('Expense record not found.', 'EXPENSE_NOT_FOUND');
    }
    if (existing.status === ExpenseStatus.VOIDED) {
      throw AppError.badRequest('This expense is already voided.', 'EXPENSE_ALREADY_VOIDED');
    }

    const updated = await tx.expense.update({
      where: { id: existing.id },
      data: {
        status: ExpenseStatus.VOIDED,
        voidReason: input.data.voidReason,
        voidedBy: input.adminUserId,
        voidedAt: new Date(),
      },
      include: expenseInclude,
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'EXPENSE_VOIDED',
      entityType: 'expenses',
      entityId: updated.id,
      oldValues: { status: existing.status, amount: existing.amount },
      newValues: { status: updated.status, voidReason: updated.voidReason },
      ipAddress: input.ipAddress,
      tx,
    });

    return updated;
  });

  return serializeData(saved);
}

export async function getExpenseReceiptForDownload(expenseId: bigint) {
  const expense = await prisma.expense.findUnique({
    where: { id: expenseId },
    select: {
      receiptFilePath: true,
      receiptOriginalFilename: true,
      receiptMimeType: true,
    },
  });
  if (!expense) {
    throw AppError.notFound('Expense record not found.', 'EXPENSE_NOT_FOUND');
  }
  if (!expense.receiptFilePath) {
    throw AppError.notFound('No receipt is attached to this expense.', 'RECEIPT_NOT_FOUND');
  }

  return {
    relativePath: expense.receiptFilePath,
    mimeType: expense.receiptMimeType ?? 'application/octet-stream',
    originalFilename: expense.receiptOriginalFilename ?? 'expense-receipt',
  };
}

export async function deleteExpenseByAdmin(input: {
  adminUserId: bigint;
  expenseId: bigint;
  ipAddress?: string;
}) {
  const deleted = await prisma.$transaction(async (tx) => {
    const existing = await tx.expense.findUnique({
      where: { id: input.expenseId },
    });
    if (!existing) {
      throw AppError.notFound('Expense record not found.', 'EXPENSE_NOT_FOUND');
    }

    await tx.expense.delete({ where: { id: existing.id } });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'EXPENSE_DELETED',
      entityType: 'expenses',
      entityId: existing.id,
      oldValues: {
        title: existing.title,
        category: existing.category,
        amount: existing.amount,
        currencyCode: existing.currencyCode,
        expenseDate: existing.expenseDate.toISOString().slice(0, 10),
        vendor: existing.vendor,
        referenceNumber: existing.referenceNumber,
        status: existing.status,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return {
      deletedExpenseId: existing.id,
      title: existing.title,
      receiptFilePath: existing.receiptFilePath,
    };
  });

  if (deleted.receiptFilePath) {
    await removePrivateFile(deleted.receiptFilePath, {
      context: `delete-expense:${deleted.deletedExpenseId.toString()}`,
    });
  }

  return serializeData({
    deletedExpenseId: deleted.deletedExpenseId,
    title: deleted.title,
  });
}
