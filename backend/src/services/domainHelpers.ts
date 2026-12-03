import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';

export async function requireCustomerProfileId(
  userId: bigint,
  tx?: Prisma.TransactionClient
): Promise<bigint> {
  const client = tx ?? prisma;
  const profile = await client.customerProfile.findUnique({
    where: { userId },
    select: { id: true },
  });
  if (!profile) {
    throw AppError.forbidden('Customer profile is required for this action.', 'PROFILE_NOT_FOUND');
  }
  return profile.id;
}

export async function requirePhotographerProfileId(
  userId: bigint,
  tx?: Prisma.TransactionClient
): Promise<bigint> {
  const client = tx ?? prisma;
  const profile = await client.photographerProfile.findUnique({
    where: { userId },
    select: { id: true },
  });
  if (!profile) {
    throw AppError.forbidden(
      'Photographer profile is required for this action.',
      'PROFILE_NOT_FOUND'
    );
  }
  return profile.id;
}

export async function createNotification(input: {
  userId: bigint;
  title: string;
  message: string;
  type: string;
  relatedEntityType?: string;
  relatedEntityId?: bigint;
  tx?: Prisma.TransactionClient;
}): Promise<void> {
  const client = input.tx ?? prisma;
  await client.notification.create({
    data: {
      userId: input.userId,
      title: input.title,
      message: input.message,
      type: input.type,
      relatedEntityType: input.relatedEntityType ?? null,
      relatedEntityId: input.relatedEntityId ?? null,
    },
  });
}
