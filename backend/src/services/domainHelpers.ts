import { AssignmentStatus, Prisma, UserRole } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';

export interface NotificationDispatchInput {
  userId: bigint;
  title: string;
  message: string;
  type: string;
  relatedEntityType?: string;
  relatedEntityId?: bigint;
  eventKey?: string;
}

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

/**
 * Persists notifications safely using skipDuplicates on (user_id, event_key).
 * Failures are logged and never roll back committed business transactions.
 */
export async function safeDispatchNotifications(
  items: NotificationDispatchInput[],
  tx?: Prisma.TransactionClient
): Promise<void> {
  if (items.length === 0) return;

  const client = tx ?? prisma;
  try {
    await client.notification.createMany({
      data: items.map((item) => ({
        userId: item.userId,
        title: item.title.slice(0, 180),
        message: item.message,
        type: item.type.slice(0, 50),
        relatedEntityType: item.relatedEntityType ?? null,
        relatedEntityId: item.relatedEntityId ?? null,
        eventKey: item.eventKey ? item.eventKey.slice(0, 160) : null,
      })),
      skipDuplicates: true,
    });
  } catch (err) {
    console.error('[NotificationDispatchError]', err);
  }
}

export async function createNotification(
  input: NotificationDispatchInput & { tx?: Prisma.TransactionClient }
): Promise<void> {
  await safeDispatchNotifications(
    [
      {
        userId: input.userId,
        title: input.title,
        message: input.message,
        type: input.type,
        relatedEntityType: input.relatedEntityType,
        relatedEntityId: input.relatedEntityId,
        eventKey: input.eventKey,
      },
    ],
    input.tx
  );
}

export async function notifyActiveAdmins(input: Omit<NotificationDispatchInput, 'userId'>): Promise<void> {
  try {
    const admins = await prisma.user.findMany({
      where: { role: UserRole.ADMIN, isActive: true },
      select: { id: true },
    });
    if (admins.length === 0) return;

    await safeDispatchNotifications(
      admins.map((admin) => ({
        ...input,
        userId: admin.id,
      }))
    );
  } catch (err) {
    console.error('[NotifyAdminsError]', err);
  }
}

export async function notifyActiveJobPhotographer(
  input: Omit<NotificationDispatchInput, 'userId'> & { jobId: bigint }
): Promise<void> {
  try {
    const activeAssignment = await prisma.jobAssignment.findFirst({
      where: {
        jobId: input.jobId,
        assignmentStatus: { in: [AssignmentStatus.ASSIGNED, AssignmentStatus.ACCEPTED] },
      },
      include: {
        photographer: {
          select: { userId: true },
        },
      },
    });
    if (!activeAssignment) return;

    await safeDispatchNotifications([
      {
        userId: activeAssignment.photographer.userId,
        title: input.title,
        message: input.message,
        type: input.type,
        relatedEntityType: input.relatedEntityType,
        relatedEntityId: input.relatedEntityId,
        eventKey: input.eventKey,
      },
    ]);
  } catch (err) {
    console.error('[NotifyPhotographerError]', err);
  }
}
