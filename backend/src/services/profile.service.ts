import { UserRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { toUserDto } from '../utils/serializer';
import { UpdateMyProfileInput } from '../validators/profile.validator';
import { recordAuditLog } from './audit.service';

export async function getMyProfile(userId: bigint) {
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
      photographerProfile: true,
    },
  });

  if (!existing || !existing.isActive) {
    throw AppError.unauthorized('Session is invalid or expired.', 'SESSION_INVALID');
  }

  const {
    fullName,
    phone,
    address,
    preferredContactMethod,
    specialization,
    bio,
    availabilityNotes,
  } = input.data;

  // Enforce role-appropriate profile fields
  if (
    input.role !== UserRole.CUSTOMER &&
    (address !== undefined || preferredContactMethod !== undefined)
  ) {
    throw AppError.forbidden(
      'Only CUSTOMER accounts can update customer profile fields.',
      'FORBIDDEN_PROFILE_FIELDS'
    );
  }

  if (
    input.role !== UserRole.PHOTOGRAPHER &&
    (specialization !== undefined ||
      bio !== undefined ||
      availabilityNotes !== undefined)
  ) {
    throw AppError.forbidden(
      'Only PHOTOGRAPHER accounts can update photographer profile fields.',
      'FORBIDDEN_PROFILE_FIELDS'
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const hasCustomerUpdates =
      input.role === UserRole.CUSTOMER &&
      (address !== undefined || preferredContactMethod !== undefined);

    const hasPhotographerUpdates =
      input.role === UserRole.PHOTOGRAPHER &&
      (specialization !== undefined ||
        bio !== undefined ||
        availabilityNotes !== undefined);

    const updatedUser = await tx.user.update({
      where: { id: input.userId },
      data: {
        ...(fullName !== undefined && { fullName }),
        ...(phone !== undefined && { phone }),
        ...(hasCustomerUpdates && {
          customerProfile: {
            upsert: {
              create: {
                address: address ?? null,
                preferredContactMethod: preferredContactMethod ?? null,
              },
              update: {
                ...(address !== undefined && { address }),
                ...(preferredContactMethod !== undefined && {
                  preferredContactMethod,
                }),
              },
            },
          },
        }),
        ...(hasPhotographerUpdates && {
          photographerProfile: {
            upsert: {
              create: {
                specialization: specialization ?? null,
                bio: bio ?? null,
                availabilityNotes: availabilityNotes ?? null,
              },
              update: {
                ...(specialization !== undefined && { specialization }),
                ...(bio !== undefined && { bio }),
                ...(availabilityNotes !== undefined && { availabilityNotes }),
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
      userId: input.userId,
      action: 'PROFILE_UPDATED',
      entityType: 'users',
      entityId: input.userId,
      oldValues: {
        fullName: existing.fullName,
        phone: existing.phone,
      },
      newValues: input.data,
      ipAddress: input.ipAddress,
      tx,
    });

    return updatedUser;
  });

  return toUserDto(updated);
}
