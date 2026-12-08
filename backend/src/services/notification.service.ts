import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { serializeData } from '../utils/serializer';
import { ListNotificationsQuery } from '../validators/notification.validator';

export async function listMyNotifications(userId: bigint, query: ListNotificationsQuery) {
  const where: Prisma.NotificationWhereInput = {
    userId,
    ...(query.unreadOnly && { readAt: null }),
  };

  const skip = (query.page - 1) * query.pageSize;

  const [items, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.pageSize,
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);

  return serializeData({
    items,
    unreadCount,
    pagination: {
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.ceil(total / query.pageSize) || 1,
    },
  });
}

export async function getMyUnreadNotificationCount(userId: bigint): Promise<number> {
  return prisma.notification.count({
    where: { userId, readAt: null },
  });
}

export async function markNotificationAsRead(userId: bigint, notificationId: bigint) {
  const existing = await prisma.notification.findUnique({
    where: { id: notificationId },
  });

  if (!existing) {
    throw AppError.notFound('Notification not found.', 'NOTIFICATION_NOT_FOUND');
  }
  if (existing.userId !== userId) {
    throw AppError.forbidden(
      'You do not have permission to access this notification.',
      'FORBIDDEN'
    );
  }

  const notification = existing.readAt
    ? existing
    : await prisma.notification.update({
        where: { id: existing.id },
        data: { readAt: new Date() },
      });

  const unreadCount = await getMyUnreadNotificationCount(userId);

  return serializeData({
    notification,
    unreadCount,
  });
}

export async function markAllNotificationsAsRead(userId: bigint) {
  const now = new Date();
  const result = await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: now },
  });

  return {
    updatedCount: result.count,
    unreadCount: 0,
  };
}

export async function deleteMyNotification(userId: bigint, notificationId: bigint) {
  const existing = await prisma.notification.findUnique({
    where: { id: notificationId },
  });
  if (!existing) {
    throw AppError.notFound('Notification not found.', 'NOTIFICATION_NOT_FOUND');
  }
  if (existing.userId !== userId) {
    throw AppError.forbidden(
      'You do not have permission to delete this notification.',
      'FORBIDDEN'
    );
  }

  await prisma.notification.delete({ where: { id: existing.id } });
  const unreadCount = await getMyUnreadNotificationCount(userId);
  return { deletedNotificationId: existing.id.toString(), unreadCount };
}
