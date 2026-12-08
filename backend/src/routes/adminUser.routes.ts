import { Router } from 'express';
import { UserRole } from '@prisma/client';
import {
  authenticate,
  requirePasswordChanged,
  requireRole,
} from '../middleware/auth';
import { validate } from '../middleware/validate';
import * as adminUserController from '../controllers/adminUser.controller';
import { idParamSchema } from '../validators/common.validator';
import {
  adminCreateUserSchema,
  adminUpdateUserSchema,
  listUsersQuerySchema,
} from '../validators/adminUser.validator';

const router = Router();

router.use(authenticate, requirePasswordChanged, requireRole(UserRole.ADMIN));

router.get(
  '/',
  validate({ query: listUsersQuerySchema }),
  adminUserController.listUsers
);

router.get(
  '/:id',
  validate({ params: idParamSchema }),
  adminUserController.getUserById
);

router.get(
  '/:id/delete-summary',
  validate({ params: idParamSchema }),
  adminUserController.getUserDeleteSummary
);

router.post(
  '/',
  validate({ body: adminCreateUserSchema }),
  adminUserController.createUser
);

router.patch(
  '/:id',
  validate({ params: idParamSchema, body: adminUpdateUserSchema }),
  adminUserController.updateUser
);

router.patch(
  '/:id/deactivate',
  validate({ params: idParamSchema }),
  adminUserController.deactivateUser
);

router.patch(
  '/:id/reactivate',
  validate({ params: idParamSchema }),
  adminUserController.reactivateUser
);

router.delete(
  '/:id',
  validate({ params: idParamSchema }),
  adminUserController.deleteUser
);

export default router;
