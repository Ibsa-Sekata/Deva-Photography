import { Router } from 'express';
import { UserRole } from '@prisma/client';
import {
  authenticate,
  requirePasswordChanged,
  requireRole,
} from '../middleware/auth';
import { validate } from '../middleware/validate';
import * as bookingController from '../controllers/booking.controller';
import { idParamSchema } from '../validators/common.validator';
import {
  adminBookingDecisionSchema,
  adminConfirmBookingSchema,
  adminUpdateBookingStatusSchema,
  listBookingsQuerySchema,
} from '../validators/booking.validator';

const router = Router();

router.use(authenticate, requirePasswordChanged, requireRole(UserRole.ADMIN));

router.get(
  '/',
  validate({ query: listBookingsQuerySchema }),
  bookingController.listAdminBookings
);

router.get(
  '/:id',
  validate({ params: idParamSchema }),
  bookingController.getAdminBooking
);

router.patch(
  '/:id/decision',
  validate({ params: idParamSchema, body: adminBookingDecisionSchema }),
  bookingController.decideBooking
);

router.patch(
  '/:id/confirm',
  validate({ params: idParamSchema, body: adminConfirmBookingSchema }),
  bookingController.confirmBooking
);

router.patch(
  '/:id/status',
  validate({ params: idParamSchema, body: adminUpdateBookingStatusSchema }),
  bookingController.updateBookingStatus
);

export default router;
