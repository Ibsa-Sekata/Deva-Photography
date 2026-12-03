import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { serializeData } from '../utils/serializer';
import {
  CreateBankAccountInput,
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
        ...(input.data.depositPercentage !== undefined && {
          depositPercentage: new Prisma.Decimal(input.data.depositPercentage.toFixed(2)),
        }),
        ...(input.data.currencyCode !== undefined && { currencyCode: input.data.currencyCode }),
        ...(input.data.maxReceiptSizeMb !== undefined && {
          maxReceiptSizeMb: input.data.maxReceiptSizeMb,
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
