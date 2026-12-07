import { UserRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import {
  normalizePhoneNumber,
  normalizeTelegramUsername,
} from '../utils/contact';
import { toUserDto } from '../utils/serializer';
import { UpdateMyProfileInput } from '../validators/profile.validator';
import { recordAuditLog } from './audit.service';

export async function getMyProfile(userId: bigint) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      customerProfile: true,
    },
  });

  if (!user || !user.isActive) {
    throw AppError.unauthorized('Session is invalid or expired.', 'SESSION_INVALID');
  }

  return toUserDto(user);
}

export async function updateMyProfile(input: {
  userId: bigint;
  role: UserRole;
  data: UpdateMyProfileInput;
  ipAddress?: string;
}) {
  const existing = await prisma.user.findUnique({
    where: { id: input.userId },
    include: {
      customerProfile: true,
    },
  });

  if (!existing || !existing.isActive) {
    throw AppError.unauthorized('Session is invalid or expired.', 'SESSION_INVALID');
  }

  const {
    fullName,
    phone,
    telegramUsername,
    email,
    address,
    preferredContactMethod,
  } = input.data;

  if (
    input.role !== UserRole.CUSTOMER &&
    (address !== undefined ||
      preferredContactMethod !== undefined ||
      telegramUsername !== undefined)
  ) {
    throw AppError.forbidden(
      'Only CUSTOMER accounts can update customer profile fields.',
      'FORBIDDEN_PROFILE_FIELDS'
    );
  }

  const normalizedPhone =
    phone !== undefined ? (phone ? normalizePhoneNumber(phone) : null) : undefined;
  const normalizedTelegram =
    telegramUsername !== undefined
      ? telegramUsername
        ? normalizeTelegramUsername(telegramUsername)
        : null
      : undefined;
  const normalizedEmail =
    email !== undefined ? (email ? email.trim().toLowerCase() : null) : undefined;

  if (normalizedPhone !== undefined && normalizedPhone !== null && normalizedPhone !== existing.phone) {
    const dupPhone = await prisma.user.findFirst({
      where: { phone: normalizedPhone, id: { not: input.userId } },
      select: { id: true },
    });
    if (dupPhone) {
      throw AppError.conflict(
        'Another account already uses this phone number.',
        'PHONE_ALREADY_EXISTS'
      );
    }
  }

  if (normalizedEmail !== undefined && normalizedEmail !== null && normalizedEmail !== existing.email) {
    const dupEmail = await prisma.user.findFirst({
      where: { email: normalizedEmail, id: { not: input.userId } },
      select: { id: true },
    });
    if (dupEmail) {
      throw AppError.conflict(
        'Another account already uses this email address.',
        'EMAIL_ALREADY_EXISTS'
      );
    }
  }

  if (
    normalizedTelegram !== undefined &&
    normalizedTelegram !== null &&
    normalizedTelegram.toLowerCase() !== existing.customerProfile?.telegramUsername?.toLowerCase()
  ) {
    const dupTelegram = await prisma.customerProfile.findFirst({
      where: {
        telegramUsername: { equals: normalizedTelegram, mode: 'insensitive' },
        userId: { not: input.userId },
      },
      select: { id: true },
    });
    if (dupTelegram) {
      throw AppError.conflict(
        'Another customer already uses this Telegram username.',
        'TELEGRAM_USERNAME_EXISTS'
      );
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const hasCustomerUpdates =
      input.role === UserRole.CUSTOMER &&
      (address !== undefined ||
        preferredContactMethod !== undefined ||
        normalizedTelegram !== undefined);

    const updatedUser = await tx.user.update({
      where: { id: input.userId },
      data: {
        ...(fullName !== undefined && { fullName }),
        ...(normalizedPhone !== undefined && { phone: normalizedPhone }),
        ...(normalizedEmail !== undefined && { email: normalizedEmail }),
        ...(hasCustomerUpdates && {
          customerProfile: {
            upsert: {
              create: {
                telegramUsername: normalizedTelegram ?? null,
                address: address ?? null,
                preferredContactMethod: preferredContactMethod ?? 'TELEGRAM',
              },
              update: {
                ...(normalizedTelegram !== undefined && {
                  telegramUsername: normalizedTelegram,
                }),
                ...(address !== undefined && { address }),
                ...(preferredContactMethod !== undefined && {
                  preferredContactMethod,
                }),
              },
            },
          },
        }),
      },
      include: {
        customerProfile: true,
      },
    });

    await recordAuditLog({
      userId: input.userId,
      action: 'PROFILE_UPDATED',
      entityType: 'users',
      entityId: input.userId,
      oldValues: {
        fullName: existing.fullName,
        phone: existing.phone,
        email: existing.email,
        telegramUsername: existing.customerProfile?.telegramUsername ?? null,
        address: existing.customerProfile?.address ?? null,
      },
      newValues: {
        fullName: updatedUser.fullName,
        phone: updatedUser.phone,
        email: updatedUser.email,
        telegramUsername: updatedUser.customerProfile?.telegramUsername ?? null,
        address: updatedUser.customerProfile?.address ?? null,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return updatedUser;
  });

  return toUserDto(updated);
}
