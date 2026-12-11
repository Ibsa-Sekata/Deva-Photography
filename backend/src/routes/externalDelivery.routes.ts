import { Router } from 'express';
import { UserRole } from '@prisma/client';
import {
  authenticate,
  requirePasswordChanged,
  requireRole,
} from '../middleware/auth';
import { validate } from '../middleware/validate';
import * as deliveryController from '../controllers/externalDelivery.controller';
import { bookingIdParamSchema, idParamSchema } from '../validators/common.validator';
import {
  customerDeliveryActionSchema,
  listDeliveriesQuerySchema,
  markBookingDeliveredSchema,
  upsertExternalDeliverySchema,
} from '../validators/statementDelivery.validator';

export const externalDeliveryRouter = Router();

externalDeliveryRouter.get(
  '/deliveries',
  authenticate,
  requirePasswordChanged,
  requireRole(UserRole.CUSTOMER),
  deliveryController.listMyDeliveries
);

externalDeliveryRouter.post(
  '/deliveries/:id/confirm',
  authenticate,
  requirePasswordChanged,
  requireRole(UserRole.CUSTOMER),
  validate({ params: idParamSchema, body: customerDeliveryActionSchema }),
  deliveryController.confirmMyDelivery
);

externalDeliveryRouter.post(
  '/deliveries/:id/report-issue',
  authenticate,
  requirePasswordChanged,
  requireRole(UserRole.CUSTOMER),
  validate({ params: idParamSchema, body: customerDeliveryActionSchema }),
  deliveryController.reportDeliveryNotReceived
);

export const adminExternalDeliveryRouter = Router();
adminExternalDeliveryRouter.use(
  authenticate,
  requirePasswordChanged,
  requireRole(UserRole.ADMIN)
);

adminExternalDeliveryRouter.get(
  '/deliveries',
  validate({ query: listDeliveriesQuerySchema }),
  deliveryController.listAdminDeliveries
);

adminExternalDeliveryRouter.put(
  '/bookings/:bookingId/delivery',
  validate({ params: bookingIdParamSchema, body: upsertExternalDeliverySchema }),
  deliveryController.upsertExternalDelivery
);

adminExternalDeliveryRouter.post(
  '/bookings/:bookingId/delivery',
  validate({ params: bookingIdParamSchema, body: upsertExternalDeliverySchema }),
  deliveryController.upsertExternalDelivery
);

adminExternalDeliveryRouter.post(
  '/bookings/:bookingId/mark-delivered',
  validate({ params: bookingIdParamSchema, body: markBookingDeliveredSchema }),
  deliveryController.markBookingDelivered
);

adminExternalDeliveryRouter.delete(
  '/deliveries/:id',
  validate({ params: idParamSchema }),
  deliveryController.deleteExternalDelivery
);
