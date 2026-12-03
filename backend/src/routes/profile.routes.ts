import { Router } from 'express';
import { UserRole } from '@prisma/client';
import {
  authenticate,
  requirePasswordChanged,
  requireRole,
} from '../middleware/auth';
import { validate } from '../middleware/validate';
import * as profileController from '../controllers/profile.controller';
import { updateMyProfileSchema } from '../validators/profile.validator';

const router = Router();

router.use(
  authenticate,
  requirePasswordChanged,
  requireRole(UserRole.ADMIN, UserRole.PHOTOGRAPHER, UserRole.CUSTOMER)
);

router.get('/me', profileController.getMe);

router.patch(
  '/me',
  validate({ body: updateMyProfileSchema }),
  profileController.updateMe
);

export default router;
