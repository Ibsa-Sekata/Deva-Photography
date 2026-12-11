import { Router } from 'express';
import { UserRole } from '@prisma/client';
import {
  authenticate,
  requirePasswordChanged,
  requireRole,
} from '../middleware/auth';
import { validate } from '../middleware/validate';
import * as serviceController from '../controllers/service.controller';
import { idParamSchema } from '../validators/common.validator';
import {
  createServiceSchema,
  listServicesQuerySchema,
  updateServiceSchema,
} from '../validators/service.validator';

const router = Router();

router.use(authenticate, requirePasswordChanged, requireRole(UserRole.ADMIN));

router.get(
  '/services',
  validate({ query: listServicesQuerySchema }),
  serviceController.listAdminServices
);

router.get(
  '/services/:id',
  validate({ params: idParamSchema }),
  serviceController.getAdminServiceById
);

router.get(
  '/services/:id/delete-summary',
  validate({ params: idParamSchema }),
  serviceController.getServiceDeleteSummary
);

router.post(
  '/services',
  validate({ body: createServiceSchema }),
  serviceController.createService
);

router.patch(
  '/services/:id',
  validate({ params: idParamSchema, body: updateServiceSchema }),
  serviceController.updateService
);

router.patch(
  '/services/:id/deactivate',
  validate({ params: idParamSchema }),
  serviceController.deactivateService
);

router.patch(
  '/services/:id/reactivate',
  validate({ params: idParamSchema }),
  serviceController.reactivateService
);

router.delete(
  '/services/:id',
  validate({ params: idParamSchema }),
  serviceController.deleteService
);

export default router;
