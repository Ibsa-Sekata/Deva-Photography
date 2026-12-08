import { Request, Response } from 'express';
import * as notificationService from '../services/notification.service';
import { asyncHandler } from '../utils/asyncHandler';
import { ListNotificationsQuery } from '../validators/notification.validator';

export const listMyNotifications = asyncHandler(async (req: Request, res: Response) => {
  const result = await notificationService.listMyNotifications(
    req.user!.userId,
    req.query as unknown as ListNotificationsQuery
  );
  res.status(200).json({ success: true, data: result });
});

export const getUnreadCount = asyncHandler(async (req: Request, res: Response) => {
  const unreadCount = await notificationService.getMyUnreadNotificationCount(req.user!.userId);
  res.status(200).json({ success: true, data: { unreadCount } });
});

export const markOneRead = asyncHandler(async (req: Request, res: Response) => {
  const notificationId = req.params.id as unknown as bigint;
  const result = await notificationService.markNotificationAsRead(
    req.user!.userId,
    notificationId
  );
  res.status(200).json({
    success: true,
    message: 'Notification marked as read.',
    data: result,
  });
});

export const markAllRead = asyncHandler(async (req: Request, res: Response) => {
  const result = await notificationService.markAllNotificationsAsRead(req.user!.userId);
  res.status(200).json({
    success: true,
    message: 'All notifications marked as read.',
    data: result,
  });
});

export const deleteNotification = asyncHandler(async (req: Request, res: Response) => {
  const notificationId = req.params.id as unknown as bigint;
  const result = await notificationService.deleteMyNotification(
    req.user!.userId,
    notificationId
  );
  res.status(200).json({
    success: true,
    message: 'Notification deleted.',
    data: result,
  });
});
