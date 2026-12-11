import { Router } from 'express';
import { UserRole } from '@prisma/client';
import {
  authenticate,
  requirePasswordChanged,
  requireRole,
} from '../middleware/auth';
import { validate } from '../middleware/validate';
import { landingImageUploadMiddleware } from '../utils/upload';
import * as landingContentController from '../controllers/landingContent.controller';
import { idParamSchema } from '../validators/common.validator';
import {
  createPortfolioItemSchema,
  reorderPortfolioSchema,
  updatePortfolioItemSchema,
} from '../validators/landingContent.validator';

const router = Router();

router.use(authenticate, requirePasswordChanged, requireRole(UserRole.ADMIN));

router.get('/landing/portfolio', landingContentController.listAdminPortfolio);

router.post(
  '/landing/portfolio',
  landingImageUploadMiddleware.single('image'),
  validate({ body: createPortfolioItemSchema }),
  landingContentController.createPortfolioItem
);

router.patch(
  '/landing/portfolio/reorder',
  validate({ body: reorderPortfolioSchema }),
  landingContentController.reorderPortfolioItems
);

router.patch(
  '/landing/portfolio/:id',
  validate({ params: idParamSchema, body: updatePortfolioItemSchema }),
  landingContentController.updatePortfolioItem
);

router.post(
  '/landing/portfolio/:id/image',
  validate({ params: idParamSchema }),
  landingImageUploadMiddleware.single('image'),
  landingContentController.replacePortfolioItemImage
);

router.delete(
  '/landing/portfolio/:id',
  validate({ params: idParamSchema }),
  landingContentController.deletePortfolioItem
);

export default router;
