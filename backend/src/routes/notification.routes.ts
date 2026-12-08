import { UserRole } from '@prisma/client';
import { Router } from 'express';
import * as notificationController from '../controllers/notification.controller';
import {
  authenticate,
  requirePasswordChanged,
  requireRole,
} from '../middleware/auth';
import { validate } from '../middleware/validate';
import { idParamSchema } from '../validators/common.validator';
import { listNotificationsQuerySchema } from '../validators/notification.validator';

const router = Router();

router.use(
  authenticate,
  requirePasswordChanged,
  requireRole(UserRole.ADMIN, UserRole.CUSTOMER)
);

router.get(
  '/',
  validate({ query: listNotificationsQuerySchema }),
  notificationController.listMyNotifications
);

router.get('/unread-count', notificationController.getUnreadCount);

router.patch('/read-all', notificationController.markAllRead);

router.patch(
  '/:id/read',
  validate({ params: idParamSchema }),
  notificationController.markOneRead
);

router.delete(
  '/:id',
  validate({ params: idParamSchema }),
  notificationController.deleteNotification
);

export default router;
