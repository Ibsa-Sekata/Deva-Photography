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
import {
  conversationKeyParamSchema,
  getConversationDetailQuerySchema,
  listConversationsQuerySchema,
  listNotificationsQuerySchema,
  markConversationReadBodySchema,
} from '../validators/notification.validator';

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

router.get(
  '/conversations',
  validate({ query: listConversationsQuerySchema }),
  notificationController.listConversations
);

router.get(
  '/conversations/:conversationKey',
  validate({ params: conversationKeyParamSchema, query: getConversationDetailQuerySchema }),
  notificationController.getConversationDetail
);

router.patch(
  '/conversations/:conversationKey/read',
  validate({ params: conversationKeyParamSchema, body: markConversationReadBodySchema }),
  notificationController.markConversationRead
);

router.delete(
  '/conversations/:conversationKey',
  validate({ params: conversationKeyParamSchema }),
  notificationController.deleteConversation
);

router.get('/unread-count', notificationController.getUnreadCount);

router.patch('/read-all', notificationController.markAllRead);

router.patch(
  '/:id/read',
  validate({ params: idParamSchema }),
  notificationController.markOneRead
);

router.patch(
  '/:id/unread',
  validate({ params: idParamSchema }),
  notificationController.markOneUnread
);

router.delete(
  '/:id',
  validate({ params: idParamSchema }),
  notificationController.deleteNotification
);

export default router;
