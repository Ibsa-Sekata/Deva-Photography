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
  adminBookingNotesSchema,
  adminConfirmBookingSchema,
  adminProposeDateSchema,
  adminRescheduleBookingSchema,
  adminSetFinalPriceSchema,
  adminUpdateAgreedPriceSchema,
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

router.get(
  '/:id/delete-summary',
  validate({ params: idParamSchema }),
  bookingController.getBookingDeleteSummary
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

router.post(
  '/:id/propose-date',
  validate({ params: idParamSchema, body: adminProposeDateSchema }),
  bookingController.proposeBookingDate
);

router.patch(
  '/:id/reschedule',
  validate({ params: idParamSchema, body: adminRescheduleBookingSchema }),
  bookingController.rescheduleBooking
);

router.patch(
  '/:id/notes',
  validate({ params: idParamSchema, body: adminBookingNotesSchema }),
  bookingController.updateInternalNotes
);

router.patch(
  '/:id/agreed-price',
  validate({ params: idParamSchema, body: adminUpdateAgreedPriceSchema }),
  bookingController.updateBookingAgreedPrice
);

router.post(
  '/:id/final-price',
  validate({ params: idParamSchema, body: adminSetFinalPriceSchema }),
  bookingController.setBookingFinalPrice
);

router.delete(
  '/:id',
  validate({ params: idParamSchema }),
  bookingController.deleteBooking
);

export default router;
