import { Router } from 'express';
import { UserRole } from '@prisma/client';
import {
  authenticate,
  requirePasswordChanged,
  requireRole,
} from '../middleware/auth';
import { validate } from '../middleware/validate';
import * as serviceController from '../controllers/service.controller';
import { idParamSchema, serviceIdParamSchema } from '../validators/common.validator';
import {
  createPackageSchema,
  createServiceSchema,
  listServicesQuerySchema,
  updatePackageSchema,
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

router.get(
  '/packages/:id/delete-summary',
  validate({ params: idParamSchema }),
  serviceController.getPackageDeleteSummary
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

router.post(
  '/services/:serviceId/packages',
  validate({ params: serviceIdParamSchema, body: createPackageSchema }),
  serviceController.createPackage
);

router.patch(
  '/packages/:id',
  validate({ params: idParamSchema, body: updatePackageSchema }),
  serviceController.updatePackage
);

router.patch(
  '/packages/:id/deactivate',
  validate({ params: idParamSchema }),
  serviceController.deactivatePackage
);

router.patch(
  '/packages/:id/reactivate',
  validate({ params: idParamSchema }),
  serviceController.reactivatePackage
);

router.delete(
  '/services/:id',
  validate({ params: idParamSchema }),
  serviceController.deleteService
);

router.delete(
  '/packages/:id',
  validate({ params: idParamSchema }),
  serviceController.deletePackage
);

export default router;
