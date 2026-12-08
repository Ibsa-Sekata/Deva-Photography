import { UserRole } from '@prisma/client';
import { Router } from 'express';
import * as feedbackController from '../controllers/feedback.controller';
import {
  authenticate,
  requirePasswordChanged,
  requireRole,
} from '../middleware/auth';
import { validate } from '../middleware/validate';
import { idParamSchema } from '../validators/common.validator';
import {
  adminModerateFeedbackSchema,
  adminReviewFeedbackSchema,
  createFeedbackSchema,
  listAdminFeedbackQuerySchema,
  updateFeedbackSchema,
} from '../validators/feedback.validator';

export const feedbackRouter = Router();

feedbackRouter.use(authenticate, requirePasswordChanged, requireRole(UserRole.CUSTOMER));

feedbackRouter.get('/my', feedbackController.listMyFeedback);

feedbackRouter.post(
  '/',
  validate({ body: createFeedbackSchema }),
  feedbackController.createFeedback
);

feedbackRouter.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateFeedbackSchema }),
  feedbackController.updateMyFeedback
);

export const adminFeedbackRouter = Router();

adminFeedbackRouter.use(authenticate, requirePasswordChanged, requireRole(UserRole.ADMIN));

adminFeedbackRouter.get(
  '/feedback',
  validate({ query: listAdminFeedbackQuerySchema }),
  feedbackController.listAdminFeedback
);

adminFeedbackRouter.patch(
  '/feedback/:id/review',
  validate({ params: idParamSchema, body: adminReviewFeedbackSchema }),
  feedbackController.reviewAdminFeedback
);

adminFeedbackRouter.patch(
  '/feedback/:id/moderate',
  validate({ params: idParamSchema, body: adminModerateFeedbackSchema }),
  feedbackController.moderateAdminFeedback
);

adminFeedbackRouter.delete(
  '/feedback/:id',
  validate({ params: idParamSchema }),
  feedbackController.deleteAdminFeedback
);
