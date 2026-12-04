import { UserRole } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import {
  generateRandomToken,
  hashPassword,
  sha256Hex,
  verifyDummyPassword,
  verifyPassword,
} from '../utils/crypto';
import { signAccessToken } from '../utils/jwt';
import { toUserDto } from '../utils/serializer';
import { recordAuditLog } from './audit.service';
import { notifyActiveAdmins } from './domainHelpers';
import { sendPasswordResetEmail } from './mailer.service';

export interface RegisterCustomerInput {
  fullName: string;
  email: string;
  phone?: string;
  password: string;
  address?: string;
  preferredContactMethod?: string;
  ipAddress?: string;
}

export async function registerCustomer(input: RegisterCustomerInput) {
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });

  if (existing) {
    throw AppError.conflict('An account with this email already exists.', 'EMAIL_ALREADY_EXISTS');
  }

  const passwordHash = await hashPassword(input.password);

  const createdUser = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        fullName: input.fullName,
        email: input.email,
        phone: input.phone ?? null,
        passwordHash,
        role: UserRole.CUSTOMER,
        isActive: true,
        mustChangePassword: false,
        tokenVersion: 1,
        customerProfile: {
          create: {
            address: input.address ?? null,
            preferredContactMethod: input.preferredContactMethod ?? null,
          },
        },
      },
      include: {
        customerProfile: true,
      },
    });

    await recordAuditLog({
      userId: user.id,
      action: 'CUSTOMER_REGISTERED',
      entityType: 'users',
      entityId: user.id,
      newValues: {
        email: user.email,
        role: user.role,
      },
      ipAddress: input.ipAddress,
      tx,
    });

    return user;
  });

  const { token } = signAccessToken({
    userId: createdUser.id,
    role: createdUser.role,
    tokenVersion: createdUser.tokenVersion,
  });

  await notifyActiveAdmins({
    title: `New Customer Registered`,
    message: `${createdUser.fullName} registered a new customer account.`,
    type: 'USER',
    relatedEntityType: 'users',
    relatedEntityId: createdUser.id,
    eventKey: `ADMIN_CUSTOMER_REGISTERED:${createdUser.id}`,
  });

  return {
    token,
    user: toUserDto(createdUser),
  };
}

export async function loginUser(input: {
  email: string;
  password: string;
  ipAddress?: string;
}) {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    include: {
      customerProfile: true,
      photographerProfile: true,
    },
  });

  if (!user) {
    await verifyDummyPassword(input.password);
    throw AppError.unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  const passwordValid = await verifyPassword(input.password, user.passwordHash);

  if (!passwordValid || !user.isActive) {
    await recordAuditLog({
      userId: user.id,
      action: 'LOGIN_FAILED',
      entityType: 'users',
      entityId: user.id,
      newValues: {
        reason: !passwordValid ? 'INVALID_PASSWORD' : 'ACCOUNT_INACTIVE',
      },
      ipAddress: input.ipAddress,
    });
    throw AppError.unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  const updatedUser = await prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
      include: {
        customerProfile: true,
        photographerProfile: true,
      },
    });

    await recordAuditLog({
      userId: updated.id,
      action: 'USER_LOGIN',
      entityType: 'users',
      entityId: updated.id,
      newValues: { role: updated.role },
      ipAddress: input.ipAddress,
      tx,
    });

    return updated;
  });

  const { token } = signAccessToken({
    userId: updatedUser.id,
    role: updatedUser.role,
    tokenVersion: updatedUser.tokenVersion,
  });

  return {
    token,
    mustChangePassword: updatedUser.mustChangePassword,
    user: toUserDto(updatedUser),
  };
}

export async function logoutUser(input: {
  userId: bigint;
  jti: string;
  expiresAt: Date;
  ipAddress?: string;
}) {
  await prisma.$transaction(async (tx) => {
    await tx.revokedToken.upsert({
      where: { jti: input.jti },
      update: {},
      create: {
        jti: input.jti,
        userId: input.userId,
        expiresAt: input.expiresAt,
      },
    });

    await tx.revokedToken.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });

    await recordAuditLog({
      userId: input.userId,
      action: 'USER_LOGOUT',
      entityType: 'users',
      entityId: input.userId,
      ipAddress: input.ipAddress,
      tx,
    });
  });
}

export async function getAuthenticatedUser(userId: bigint) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      customerProfile: true,
      photographerProfile: true,
    },
  });

  if (!user || !user.isActive) {
    throw AppError.unauthorized('Session is invalid or expired.', 'SESSION_INVALID');
  }

  return toUserDto(user);
}

export async function changePassword(input: {
  userId: bigint;
  currentPassword: string;
  newPassword: string;
  ipAddress?: string;
}) {
  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    include: {
      customerProfile: true,
      photographerProfile: true,
    },
  });

  if (!user || !user.isActive) {
    throw AppError.unauthorized('Session is invalid or expired.', 'SESSION_INVALID');
  }

  const currentMatches = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!currentMatches) {
    throw AppError.unauthorized('Current password is incorrect.', 'INVALID_CURRENT_PASSWORD');
  }

  const sameAsCurrent = await verifyPassword(input.newPassword, user.passwordHash);
  if (sameAsCurrent) {
    throw AppError.badRequest(
      'New password must be different from the current password.',
      'SAME_PASSWORD'
    );
  }

  const newHash = await hashPassword(input.newPassword);

  const updatedUser = await prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id: user.id },
      data: {
        passwordHash: newHash,
        mustChangePassword: false,
        tokenVersion: { increment: 1 },
      },
      include: {
        customerProfile: true,
        photographerProfile: true,
      },
    });

    await recordAuditLog({
      userId: updated.id,
      action: 'PASSWORD_CHANGED',
      entityType: 'users',
      entityId: updated.id,
      oldValues: { mustChangePassword: user.mustChangePassword },
      newValues: { mustChangePassword: false, sessionsInvalidated: true },
      ipAddress: input.ipAddress,
      tx,
    });

    return updated;
  });

  const { token } = signAccessToken({
    userId: updatedUser.id,
    role: updatedUser.role,
    tokenVersion: updatedUser.tokenVersion,
  });

  return {
    token,
    user: toUserDto(updatedUser),
  };
}

export async function requestPasswordReset(input: {
  email: string;
  ipAddress?: string;
}) {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    select: {
      id: true,
      email: true,
      fullName: true,
      isActive: true,
    },
  });

  if (!user || !user.isActive) {
    return;
  }

  const rawToken = generateRandomToken(32);
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(
    Date.now() + env.PASSWORD_RESET_EXPIRES_MINUTES * 60 * 1000
  );

  await prisma.$transaction(async (tx) => {
    // Invalidate any prior unused reset tokens for this user
    await tx.passwordResetToken.updateMany({
      where: {
        userId: user.id,
        usedAt: null,
      },
      data: {
        usedAt: new Date(),
      },
    });

    await tx.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    await recordAuditLog({
      userId: user.id,
      action: 'PASSWORD_RESET_REQUESTED',
      entityType: 'password_reset_tokens',
      entityId: user.id,
      newValues: { expiresAt: expiresAt.toISOString() },
      ipAddress: input.ipAddress,
      tx,
    });
  });

  await sendPasswordResetEmail({
    to: user.email,
    fullName: user.fullName,
    rawToken,
    expiresAt,
  });
}

export async function resetPassword(input: {
  token: string;
  newPassword: string;
  ipAddress?: string;
}) {
  const tokenHash = sha256Hex(input.token);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const resetRecord = await tx.passwordResetToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            isActive: true,
          },
        },
      },
    });

    if (
      !resetRecord ||
      resetRecord.usedAt !== null ||
      resetRecord.expiresAt <= now ||
      !resetRecord.user.isActive
    ) {
      throw AppError.badRequest(
        'Reset token is invalid or has expired.',
        'INVALID_OR_EXPIRED_RESET_TOKEN'
      );
    }

    const claimed = await tx.passwordResetToken.updateMany({
      where: {
        id: resetRecord.id,
        usedAt: null,
      },
      data: {
        usedAt: now,
      },
    });

    if (claimed.count !== 1) {
      throw AppError.badRequest(
        'Reset token has already been used.',
        'INVALID_OR_EXPIRED_RESET_TOKEN'
      );
    }

    const newHash = await hashPassword(input.newPassword);

    await tx.user.update({
      where: { id: resetRecord.userId },
      data: {
        passwordHash: newHash,
        mustChangePassword: false,
        tokenVersion: { increment: 1 },
      },
    });

    await recordAuditLog({
      userId: resetRecord.userId,
      action: 'PASSWORD_RESET_COMPLETED',
      entityType: 'users',
      entityId: resetRecord.userId,
      newValues: { sessionsInvalidated: true },
      ipAddress: input.ipAddress,
      tx,
    });
  });
}
