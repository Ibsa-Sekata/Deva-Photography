import { Prisma, UserRole } from '@prisma/client';
import { buildTelegramLink } from './contact';

export type Serialized<T> = T extends bigint
  ? string
  : T extends Prisma.Decimal
    ? string
    : T extends Date
      ? string
      : T extends Array<infer U>
        ? Array<Serialized<U>>
        : T extends object
          ? { [K in keyof T]: Serialized<T[K]> }
          : T;

/**
 * Recursively converts BigInt -> string, Prisma.Decimal -> exact decimal string,
 * and Date -> ISO-8601 UTC string so Express JSON responses never fail or lose precision.
 */
export function serializeData<T>(value: T): Serialized<T> {
  if (value === null || value === undefined) {
    return value as Serialized<T>;
  }

  if (typeof value === 'bigint') {
    return value.toString() as Serialized<T>;
  }

  if (Prisma.Decimal.isDecimal(value)) {
    return value.toString() as Serialized<T>;
  }

  if (value instanceof Date) {
    return value.toISOString() as Serialized<T>;
  }

  if (Array.isArray(value)) {
    return value.map((item) => serializeData(item)) as Serialized<T>;
  }

  if (typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        result[key] = serializeData(val);
      }
    }
    return result as Serialized<T>;
  }

  return value as Serialized<T>;
}

/**
 * Defensive JSON.stringify replacer for Express `app.set('json replacer', ...)`.
 */
export function jsonReplacer(_key: string, value: unknown): unknown {
  if (typeof value === 'bigint') {
    return value.toString();
  }
  if (Prisma.Decimal.isDecimal(value)) {
    return value.toString();
  }
  return value;
}

export interface UserDtoSource {
  id: bigint;
  fullName: string;
  email: string | null;
  phone: string | null;
  role: UserRole;
  isActive: boolean;
  mustChangePassword: boolean;
  emailVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  customerProfile?: {
    id: bigint;
    telegramUsername?: string | null;
    address: string | null;
    preferredContactMethod: string | null;
    profileNotes: string | null;
    createdAt: Date;
    updatedAt: Date;
  } | null;
  photographerProfile?: {
    id: bigint;
    specialization: string | null;
    bio: string | null;
    availabilityNotes: string | null;
    createdAt: Date;
    updatedAt: Date;
  } | null;
}

/**
 * Explicit allowlisted user DTO — guarantees passwordHash, tokenVersion,
 * and reset tokens are never exposed in API responses.
 */
export function toUserDto(user: UserDtoSource) {
  const enrichedCustomerProfile =
    user.customerProfile !== undefined && user.customerProfile !== null
      ? {
          ...user.customerProfile,
          telegramUsername: user.customerProfile.telegramUsername ?? null,
          telegramLink: buildTelegramLink(user.customerProfile.telegramUsername),
        }
      : user.customerProfile;

  const needsContactSetup =
    user.role === UserRole.CUSTOMER &&
    (!user.phone || !user.customerProfile?.telegramUsername);

  return serializeData({
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    ...(user.customerProfile !== undefined && {
      telegramUsername: user.customerProfile?.telegramUsername ?? null,
      telegramLink: buildTelegramLink(user.customerProfile?.telegramUsername),
    }),
    role: user.role,
    isActive: user.isActive,
    mustChangePassword: user.mustChangePassword,
    needsContactSetup,
    emailVerifiedAt: user.emailVerifiedAt,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    ...(user.customerProfile !== undefined && {
      customerProfile: enrichedCustomerProfile,
    }),
    ...(user.photographerProfile !== undefined && {
      photographerProfile: user.photographerProfile,
    }),
  });
}
