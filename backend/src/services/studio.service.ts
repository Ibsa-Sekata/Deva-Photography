import { BookingStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { serializeData } from '../utils/serializer';
import {
  CreateBankAccountInput,
  CreateBlockedDateInput,
  UpdateBankAccountInput,
  UpdateStudioSettingsInput,
} from '../validators/studio.validator';
import { recordAuditLog } from './audit.service';

export async function getStudioSettings() {
  const settings = await prisma.studioSetting.findFirst({
    orderBy: { id: 'asc' },
  });

  if (!settings) {
    throw AppError.notFound('Studio settings have not been initialized.', 'SETTINGS_NOT_FOUND');
  }

  return serializeData(settings);
}

export async function updateStudioSettings(input: {
  adminUserId: bigint;
  data: UpdateStudioSettingsInput;
  ipAddress?: string;
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.studioSetting.findFirst({
      orderBy: { id: 'asc' },
    });

    if (!existing) {
      throw AppError.notFound('Studio settings have not been initialized.', 'SETTINGS_NOT_FOUND');
    }

    const settings = await tx.studioSetting.update({
      where: { id: existing.id },
      data: {
        ...(input.data.studioName !== undefined && { studioName: input.data.studioName }),
        ...(input.data.studioPhone !== undefined && { studioPhone: input.data.studioPhone }),
        ...(input.data.studioEmail !== undefined && { studioEmail: input.data.studioEmail }),
        ...(input.data.studioAddress !== undefined && { studioAddress: input.data.studioAddress }),
        ...(input.data.depositPercentage !== undefined && {
          depositPercentage: new Prisma.Decimal(input.data.depositPercentage.toFixed(2)),
        }),
        ...(input.data.currencyCode !== undefined && { currencyCode: input.data.currencyCode }),
        ...(input.data.maxReceiptSizeMb !== undefined && {
          maxReceiptSizeMb: input.data.maxReceiptSizeMb,
        }),
        ...(input.data.maxPhotoSizeMb !== undefined && {
          maxPhotoSizeMb: input.data.maxPhotoSizeMb,
        }),
        ...(input.data.acceptedReceiptFormats !== undefined && {
          acceptedReceiptFormats: input.data.acceptedReceiptFormats,
        }),
        ...(input.data.includedRevisionRounds !== undefined && {
          includedRevisionRounds: input.data.includedRevisionRounds,
        }),
        ...(input.data.paymentReviewTargetHours !== undefined && {
          paymentReviewTargetHours: input.data.paymentReviewTargetHours,
        }),
        ...(input.data.workingDays !== undefined && { workingDays: input.data.workingDays }),
        ...(input.data.workStartTime !== undefined && { workStartTime: input.data.workStartTime }),
        ...(input.data.workEndTime !== undefined && { workEndTime: input.data.workEndTime }),
        ...(input.data.defaultAppointmentDurationMinutes !== undefined && {
          defaultAppointmentDurationMinutes: input.data.defaultAppointmentDurationMinutes,
        }),
        ...(input.data.maxConcurrentBookings !== undefined && {
          maxConcurrentBookings: input.data.maxConcurrentBookings,
        }),
        updatedBy: input.adminUserId,
      },
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'STUDIO_SETTINGS_UPDATED',
      entityType: 'studio_settings',
      entityId: settings.id,
      oldValues: {
        studioName: existing.studioName,
        depositPercentage: existing.depositPercentage,
        currencyCode: existing.currencyCode,
        maxReceiptSizeMb: existing.maxReceiptSizeMb,
        acceptedReceiptFormats: existing.acceptedReceiptFormats,
        includedRevisionRounds: existing.includedRevisionRounds,
        paymentReviewTargetHours: existing.paymentReviewTargetHours,
      },
      newValues: input.data,
      ipAddress: input.ipAddress,
      tx,
    });

    return settings;
  });

  return serializeData(updated);
}

export async function listActiveBankAccountsForTransfer() {
  const accounts = await prisma.studioBankAccount.findMany({
    where: { isActive: true },
    select: {
      id: true,
      bankName: true,
      accountHolder: true,
      accountNumber: true,
      branchName: true,
      instructions: true,
    },
    orderBy: { id: 'asc' },
  });

  return serializeData(accounts);
}

export async function listAdminBankAccounts() {
  const accounts = await prisma.studioBankAccount.findMany({
    orderBy: { id: 'asc' },
  });

  return serializeData(accounts);
}

export async function createBankAccount(input: {
  adminUserId: bigint;
  data: CreateBankAccountInput;
  ipAddress?: string;
}) {
  const created = await prisma.$transaction(async (tx) => {
    const account = await tx.studioBankAccount.create({
      data: {
        bankName: input.data.bankName,
        accountHolder: input.data.accountHolder,
        accountNumber: input.data.accountNumber,
        branchName: input.data.branchName ?? null,
        instructions: input.data.instructions ?? null,
        isActive: input.data.isActive ?? true,
      },
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'BANK_ACCOUNT_CREATED',
      entityType: 'studio_bank_accounts',
      entityId: account.id,
      newValues: {
        bankName: account.bankName,
        accountHolder: account.accountHolder,
        accountNumber: account.accountNumber,
        isActive: account.isActive,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return account;
  });

  return serializeData(created);
}

export async function updateBankAccount(input: {
  adminUserId: bigint;
  accountId: bigint;
  data: UpdateBankAccountInput;
  ipAddress?: string;
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.studioBankAccount.findUnique({
      where: { id: input.accountId },
    });

    if (!existing) {
      throw AppError.notFound('Bank account not found.', 'BANK_ACCOUNT_NOT_FOUND');
    }

    const account = await tx.studioBankAccount.update({
      where: { id: input.accountId },
      data: {
        ...(input.data.bankName !== undefined && { bankName: input.data.bankName }),
        ...(input.data.accountHolder !== undefined && {
          accountHolder: input.data.accountHolder,
        }),
        ...(input.data.accountNumber !== undefined && {
          accountNumber: input.data.accountNumber,
        }),
        ...(input.data.branchName !== undefined && { branchName: input.data.branchName }),
        ...(input.data.instructions !== undefined && {
          instructions: input.data.instructions,
        }),
        ...(input.data.isActive !== undefined && { isActive: input.data.isActive }),
      },
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'BANK_ACCOUNT_UPDATED',
      entityType: 'studio_bank_accounts',
      entityId: account.id,
      oldValues: {
        bankName: existing.bankName,
        accountHolder: existing.accountHolder,
        accountNumber: existing.accountNumber,
        isActive: existing.isActive,
      },
      newValues: input.data,
      ipAddress: input.ipAddress,
      tx,
    });

    return account;
  });

  return serializeData(updated);
}

export async function setBankAccountActiveStatus(input: {
  adminUserId: bigint;
  accountId: bigint;
  isActive: boolean;
  ipAddress?: string;
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.studioBankAccount.findUnique({
      where: { id: input.accountId },
    });

    if (!existing) {
      throw AppError.notFound('Bank account not found.', 'BANK_ACCOUNT_NOT_FOUND');
    }

    const account = await tx.studioBankAccount.update({
      where: { id: input.accountId },
      data: { isActive: input.isActive },
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: input.isActive ? 'BANK_ACCOUNT_REACTIVATED' : 'BANK_ACCOUNT_DEACTIVATED',
      entityType: 'studio_bank_accounts',
      entityId: account.id,
      oldValues: { isActive: existing.isActive },
      newValues: { isActive: account.isActive },
      ipAddress: input.ipAddress,
      tx,
    });

    return account;
  });

  return serializeData(updated);
}

export async function listBlockedDates() {
  const blockedDates = await prisma.studioBlockedDate.findMany({
    orderBy: { blockedDate: 'asc' },
  });
  return serializeData(blockedDates);
}

export async function addBlockedDate(input: {
  adminUserId: bigint;
  data: CreateBlockedDateInput;
  ipAddress?: string;
}) {
  const target = new Date(`${input.data.blockedDate}T00:00:00.000Z`);
  const existing = await prisma.studioBlockedDate.findUnique({
    where: { blockedDate: target },
  });
  if (existing) {
    throw AppError.conflict('This date is already marked as unavailable.', 'DATE_ALREADY_BLOCKED');
  }

  const created = await prisma.$transaction(async (tx) => {
    const blocked = await tx.studioBlockedDate.create({
      data: {
        blockedDate: target,
        reason: input.data.reason ?? null,
        createdBy: input.adminUserId,
      },
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'STUDIO_BLOCKED_DATE_ADDED',
      entityType: 'studio_blocked_dates',
      entityId: blocked.id,
      newValues: { blockedDate: input.data.blockedDate, reason: blocked.reason },
      ipAddress: input.ipAddress,
      tx,
    });

    return blocked;
  });

  return serializeData(created);
}

export async function removeBlockedDate(input: {
  adminUserId: bigint;
  blockedDateId: bigint;
  ipAddress?: string;
}) {
  const existing = await prisma.studioBlockedDate.findUnique({
    where: { id: input.blockedDateId },
  });
  if (!existing) {
    throw AppError.notFound('Blocked date entry not found.', 'BLOCKED_DATE_NOT_FOUND');
  }

  await prisma.$transaction(async (tx) => {
    await tx.studioBlockedDate.delete({ where: { id: input.blockedDateId } });
    await recordAuditLog({
      userId: input.adminUserId,
      action: 'STUDIO_BLOCKED_DATE_REMOVED',
      entityType: 'studio_blocked_dates',
      entityId: input.blockedDateId,
      oldValues: {
        blockedDate: existing.blockedDate.toISOString().slice(0, 10),
        reason: existing.reason,
      },
      ipAddress: input.ipAddress,
      tx,
    });
  });
}

export async function getPublicAvailability(query: { fromDate?: string; toDate?: string }) {
  const settings = await prisma.studioSetting.findFirst({ orderBy: { id: 'asc' } });
  const now = new Date();
  const start = query.fromDate
    ? new Date(`${query.fromDate}T00:00:00.000Z`)
    : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const end = query.toDate
    ? new Date(`${query.toDate}T00:00:00.000Z`)
    : new Date(start.getTime() + 60 * 24 * 60 * 60 * 1000);

  const [blockedDates, bookedSlots] = await Promise.all([
    prisma.studioBlockedDate.findMany({
      where: { blockedDate: { gte: start, lte: end } },
      select: { blockedDate: true, reason: true },
      orderBy: { blockedDate: 'asc' },
    }),
    prisma.booking.findMany({
      where: {
        requestedDate: { gte: start, lte: end },
        status: {
          in: [
            BookingStatus.CONFIRMED,
            BookingStatus.PARTIALLY_PAID,
            BookingStatus.IN_PROGRESS,
          ],
        },
      },
      select: {
        requestedDate: true,
        requestedStartTime: true,
        durationMinutes: true,
        service: { select: { durationMinutes: true } },
        package: { select: { durationMinutes: true } },
      },
      orderBy: [{ requestedDate: 'asc' }, { requestedStartTime: 'asc' }],
    }),
  ]);

  const defaultDuration = settings?.defaultAppointmentDurationMinutes ?? 60;

  return serializeData({
    workingDays: settings?.workingDays ?? [1, 2, 3, 4, 5, 6],
    workStartTime: settings?.workStartTime ?? '09:00',
    workEndTime: settings?.workEndTime ?? '18:00',
    defaultAppointmentDurationMinutes: defaultDuration,
    maxConcurrentBookings: settings?.maxConcurrentBookings ?? 1,
    blockedDates: blockedDates.map((b) => ({
      date: b.blockedDate.toISOString().slice(0, 10),
      reason: b.reason,
    })),
    occupiedSlots: bookedSlots.map((b) => ({
      date: b.requestedDate.toISOString().slice(0, 10),
      startTime: b.requestedStartTime
        ? b.requestedStartTime.toISOString().slice(11, 16)
        : null,
      durationMinutes:
        b.durationMinutes ??
        b.package?.durationMinutes ??
        b.service?.durationMinutes ??
        defaultDuration,
    })),
  });
}

export async function deleteBankAccountByAdmin(input: {
  adminUserId: bigint;
  accountId: bigint;
  ipAddress?: string;
}) {
  const deleted = await prisma.$transaction(async (tx) => {
    const existing = await tx.studioBankAccount.findUnique({
      where: { id: input.accountId },
    });
    if (!existing) {
      throw AppError.notFound('Bank account not found.', 'BANK_ACCOUNT_NOT_FOUND');
    }

    const referencedPaymentsCount = await tx.payment.count({
      where: {
        bankName: { equals: existing.bankName, mode: 'insensitive' },
      },
    });

    await tx.studioBankAccount.delete({ where: { id: existing.id } });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'BANK_ACCOUNT_DELETED',
      entityType: 'studio_bank_accounts',
      entityId: existing.id,
      oldValues: {
        bankName: existing.bankName,
        accountNumber: existing.accountNumber,
        accountHolder: existing.accountHolder,
        referencedPaymentsCount,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return {
      deletedBankAccountId: existing.id,
      bankName: existing.bankName,
      referencedPaymentsCount,
    };
  });

  return serializeData(deleted);
}
