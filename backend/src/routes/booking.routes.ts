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
  createBookingSchema,
  customerCancelBookingSchema,
  listBookingsQuerySchema,
} from '../validators/booking.validator';

const router = Router();

router.use(authenticate, requirePasswordChanged, requireRole(UserRole.CUSTOMER));

router.post(
  '/',
  validate({ body: createBookingSchema }),
  bookingController.createBooking
);

router.get(
  '/',
  validate({ query: listBookingsQuerySchema }),
  bookingController.listMyBookings
);

router.get(
  '/:id',
  validate({ params: idParamSchema }),
  bookingController.getMyBooking
);

router.patch(
  '/:id/submit',
  validate({ params: idParamSchema }),
  bookingController.submitMyBooking
);

router.patch(
  '/:id/cancel',
  validate({ params: idParamSchema, body: customerCancelBookingSchema }),
  bookingController.cancelMyBooking
);

export default router;
