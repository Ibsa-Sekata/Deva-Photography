import { Prisma, UserRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import {
  normalizePhoneNumber,
  normalizeTelegramUsername,
} from '../utils/contact';
import { hashPassword } from '../utils/crypto';
import { toUserDto } from '../utils/serializer';
import {
  AdminCreateUserInput,
  AdminUpdateUserInput,
  ListUsersQuery,
} from '../validators/adminUser.validator';
import { recordAuditLog } from './audit.service';

export async function listUsers(query: ListUsersQuery) {
  const where: Prisma.UserWhereInput = {
    ...(query.role && { role: query.role }),
    ...(query.isActive !== undefined && { isActive: query.isActive }),
    ...(query.search && {
      OR: [
        { fullName: { contains: query.search, mode: 'insensitive' } },
        { email: { contains: query.search, mode: 'insensitive' } },
        { phone: { contains: query.search, mode: 'insensitive' } },
        {
          customerProfile: {
            telegramUsername: { contains: query.search.replace(/^@+/, ''), mode: 'insensitive' },
          },
        },
      ],
    }),
  };

  const skip = (query.page - 1) * query.pageSize;

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      include: {
        customerProfile: true,
        photographerProfile: true,
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.pageSize,
    }),
    prisma.user.count({ where }),
  ]);

  return {
    items: users.map(toUserDto),
    pagination: {
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.ceil(total / query.pageSize) || 1,
    },
  };
}

export async function getUserById(userId: bigint) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      customerProfile: true,
      photographerProfile: true,
    },
  });

  if (!user) {
    throw AppError.notFound('User not found.', 'USER_NOT_FOUND');
  }

  return toUserDto(user);
}

export async function createUserByAdmin(input: {
  adminUserId: bigint;
  data: AdminCreateUserInput;
  ipAddress?: string;
}) {
  const normalizedPhone = input.data.phone
    ? normalizePhoneNumber(input.data.phone)
    : null;
  const normalizedTelegram = input.data.telegramUsername
    ? normalizeTelegramUsername(input.data.telegramUsername)
    : null;
  const normalizedEmail = input.data.email
    ? input.data.email.trim().toLowerCase()
    : null;

  const [dupEmail, dupPhone, dupTelegram] = await Promise.all([
    normalizedEmail
      ? prisma.user.findUnique({ where: { email: normalizedEmail }, select: { id: true } })
      : Promise.resolve(null),
    normalizedPhone
      ? prisma.user.findUnique({ where: { phone: normalizedPhone }, select: { id: true } })
      : Promise.resolve(null),
    normalizedTelegram
      ? prisma.customerProfile.findFirst({
          where: { telegramUsername: { equals: normalizedTelegram, mode: 'insensitive' } },
          select: { id: true },
        })
      : Promise.resolve(null),
  ]);

  if (dupEmail) {
    throw AppError.conflict('An account with this email already exists.', 'EMAIL_ALREADY_EXISTS');
  }
  if (dupPhone) {
    throw AppError.conflict('An account with this phone number already exists.', 'PHONE_ALREADY_EXISTS');
  }
  if (dupTelegram) {
    throw AppError.conflict(
      'A customer with this Telegram username already exists.',
      'TELEGRAM_USERNAME_EXISTS'
    );
  }

  const passwordHash = await hashPassword(input.data.password);

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        fullName: input.data.fullName,
        email: normalizedEmail,
        phone: normalizedPhone,
        passwordHash,
        role: input.data.role,
        isActive: true,
        mustChangePassword: input.data.mustChangePassword ?? false,
        tokenVersion: 1,
        ...(input.data.role === UserRole.CUSTOMER && {
          customerProfile: {
            create: {
              telegramUsername: normalizedTelegram,
              address: input.data.address ?? null,
              preferredContactMethod: input.data.preferredContactMethod ?? 'TELEGRAM',
              profileNotes: input.data.profileNotes ?? null,
            },
          },
        }),
      },
      include: {
        customerProfile: true,
        photographerProfile: true,
      },
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'ADMIN_USER_CREATED',
      entityType: 'users',
      entityId: user.id,
      newValues: {
        email: user.email,
        phone: user.phone,
        telegramUsername: normalizedTelegram,
        role: user.role,
        fullName: user.fullName,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return user;
  });

  return toUserDto(created);
}

async function ensureAdminIntegrity(
  tx: Prisma.TransactionClient,
  targetUser: { id: bigint; role: UserRole; isActive: boolean },
  actingAdminId: bigint,
  nextRole: UserRole,
  nextActive: boolean
): Promise<void> {
  if (targetUser.id === actingAdminId && (!nextActive || nextRole !== UserRole.ADMIN)) {
    throw AppError.badRequest(
      'You cannot deactivate or remove ADMIN role from your own active account.',
      'CANNOT_MODIFY_SELF_ADMIN'
    );
  }

  if (targetUser.role === UserRole.ADMIN && targetUser.isActive && (!nextActive || nextRole !== UserRole.ADMIN)) {
    if (targetUser.id === 1n) {
      throw AppError.forbidden(
        'The primary initial ADMIN account cannot be deactivated or demoted.',
        'PRIMARY_ADMIN_PROTECTED'
      );
    }

    const activeAdmins = await tx.user.count({
      where: { role: UserRole.ADMIN, isActive: true },
    });

    if (activeAdmins <= 1) {
      throw AppError.badRequest(
        'At least one active ADMIN account must remain in the system.',
        'LAST_ADMIN_PROTECTED'
      );
    }
  }
}

export async function updateUserByAdmin(input: {
  adminUserId: bigint;
  targetUserId: bigint;
  data: AdminUpdateUserInput;
  ipAddress?: string;
}) {
  const existingPrecheck = await prisma.user.findUnique({
    where: { id: input.targetUserId },
    include: { customerProfile: true },
  });
  if (!existingPrecheck) {
    throw AppError.notFound('User not found.', 'USER_NOT_FOUND');
  }

  const normalizedPhone =
    input.data.phone !== undefined
      ? input.data.phone
        ? normalizePhoneNumber(input.data.phone)
        : null
      : undefined;
  const normalizedTelegram =
    input.data.telegramUsername !== undefined
      ? input.data.telegramUsername
        ? normalizeTelegramUsername(input.data.telegramUsername)
        : null
      : undefined;
  const normalizedEmail =
    input.data.email !== undefined
      ? input.data.email
        ? input.data.email.trim().toLowerCase()
        : null
      : undefined;

  if (normalizedPhone !== undefined && normalizedPhone !== null && normalizedPhone !== existingPrecheck.phone) {
    const dupPhone = await prisma.user.findFirst({
      where: { phone: normalizedPhone, id: { not: input.targetUserId } },
      select: { id: true },
    });
    if (dupPhone) {
      throw AppError.conflict('Another account already uses this phone number.', 'PHONE_ALREADY_EXISTS');
    }
  }

  if (normalizedEmail !== undefined && normalizedEmail !== null && normalizedEmail !== existingPrecheck.email) {
    const dupEmail = await prisma.user.findFirst({
      where: { email: normalizedEmail, id: { not: input.targetUserId } },
      select: { id: true },
    });
    if (dupEmail) {
      throw AppError.conflict('Another account already uses this email address.', 'EMAIL_ALREADY_EXISTS');
    }
  }

  if (
    normalizedTelegram !== undefined &&
    normalizedTelegram !== null &&
    normalizedTelegram.toLowerCase() !== existingPrecheck.customerProfile?.telegramUsername?.toLowerCase()
  ) {
    const dupTelegram = await prisma.customerProfile.findFirst({
      where: {
        telegramUsername: { equals: normalizedTelegram, mode: 'insensitive' },
        userId: { not: input.targetUserId },
      },
      select: { id: true },
    });
    if (dupTelegram) {
      throw AppError.conflict('Another customer already uses this Telegram username.', 'TELEGRAM_USERNAME_EXISTS');
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({
      where: { id: input.targetUserId },
      include: {
        customerProfile: true,
        photographerProfile: true,
      },
    });

    if (!existing) {
      throw AppError.notFound('User not found.', 'USER_NOT_FOUND');
    }

    const nextRole = input.data.role ?? existing.role;
    await ensureAdminIntegrity(tx, existing, input.adminUserId, nextRole, existing.isActive);

    const hasCustomerFields =
      normalizedTelegram !== undefined ||
      input.data.address !== undefined ||
      input.data.preferredContactMethod !== undefined ||
      input.data.profileNotes !== undefined;

    const roleChanged = nextRole !== existing.role;

    const user = await tx.user.update({
      where: { id: input.targetUserId },
      data: {
        ...(input.data.fullName !== undefined && { fullName: input.data.fullName }),
        ...(normalizedEmail !== undefined && { email: normalizedEmail }),
        ...(normalizedPhone !== undefined && { phone: normalizedPhone }),
        ...(input.data.role !== undefined && { role: input.data.role }),
        ...(input.data.mustChangePassword !== undefined && {
          mustChangePassword: input.data.mustChangePassword,
        }),
        ...(roleChanged && { tokenVersion: { increment: 1 } }),
        ...(nextRole === UserRole.CUSTOMER &&
          (hasCustomerFields || !existing.customerProfile) && {
            customerProfile: {
              upsert: {
                create: {
                  telegramUsername: normalizedTelegram ?? null,
                  address: input.data.address ?? null,
                  preferredContactMethod: input.data.preferredContactMethod ?? 'TELEGRAM',
                  profileNotes: input.data.profileNotes ?? null,
                },
                update: {
                  ...(normalizedTelegram !== undefined && {
                    telegramUsername: normalizedTelegram,
                  }),
                  ...(input.data.address !== undefined && { address: input.data.address }),
                  ...(input.data.preferredContactMethod !== undefined && {
                    preferredContactMethod: input.data.preferredContactMethod,
                  }),
                  ...(input.data.profileNotes !== undefined && {
                    profileNotes: input.data.profileNotes,
                  }),
                },
              },
            },
          }),
      },
      include: {
        customerProfile: true,
        photographerProfile: true,
      },
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: 'ADMIN_USER_UPDATED',
      entityType: 'users',
      entityId: user.id,
      oldValues: {
        fullName: existing.fullName,
        phone: existing.phone,
        telegramUsername: existing.customerProfile?.telegramUsername ?? null,
        role: existing.role,
      },
      newValues: {
        ...input.data,
        ...(normalizedTelegram !== undefined && { telegramUsername: normalizedTelegram }),
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return user;
  });

  return toUserDto(updated);
}

export async function setUserActiveStatusByAdmin(input: {
  adminUserId: bigint;
  targetUserId: bigint;
  isActive: boolean;
  ipAddress?: string;
}) {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({
      where: { id: input.targetUserId },
      include: {
        customerProfile: true,
        photographerProfile: true,
      },
    });

    if (!existing) {
      throw AppError.notFound('User not found.', 'USER_NOT_FOUND');
    }

    await ensureAdminIntegrity(tx, existing, input.adminUserId, existing.role, input.isActive);

    const user = await tx.user.update({
      where: { id: input.targetUserId },
      data: {
        isActive: input.isActive,
        ...(!input.isActive && { tokenVersion: { increment: 1 } }),
      },
      include: {
        customerProfile: true,
        photographerProfile: true,
      },
    });

    await recordAuditLog({
      userId: input.adminUserId,
      action: input.isActive ? 'ADMIN_USER_REACTIVATED' : 'ADMIN_USER_DEACTIVATED',
      entityType: 'users',
      entityId: user.id,
      oldValues: { isActive: existing.isActive },
      newValues: { isActive: user.isActive },
      ipAddress: input.ipAddress,
      tx,
    });

    return user;
  });

  return toUserDto(updated);
}
