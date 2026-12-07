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
  customerRespondProposalSchema,
  listBookingsQuerySchema,
} from '../validators/booking.validator';

const router = Router();

// Apply auth per router, and apply CUSTOMER role per route so shared sub-paths
// like /api/bookings/:bookingId/quotations and /contract fall through to quotationContractRouter.
router.use(authenticate, requirePasswordChanged);

router.post(
  '/',
  requireRole(UserRole.CUSTOMER),
  validate({ body: createBookingSchema }),
  bookingController.createBooking
);

router.get(
  '/',
  requireRole(UserRole.CUSTOMER),
  validate({ query: listBookingsQuerySchema }),
  bookingController.listMyBookings
);

router.get(
  '/:id',
  requireRole(UserRole.CUSTOMER),
  validate({ params: idParamSchema }),
  bookingController.getMyBooking
);

router.patch(
  '/:id/submit',
  requireRole(UserRole.CUSTOMER),
  validate({ params: idParamSchema }),
  bookingController.submitMyBooking
);

router.patch(
  '/:id/cancel',
  requireRole(UserRole.CUSTOMER),
  validate({ params: idParamSchema, body: customerCancelBookingSchema }),
  bookingController.cancelMyBooking
);

router.post(
  '/:id/proposal/respond',
  requireRole(UserRole.CUSTOMER),
  validate({ params: idParamSchema, body: customerRespondProposalSchema }),
  bookingController.respondProposedDate
);

export default router;
