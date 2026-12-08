import { Router } from 'express';
import { UserRole } from '@prisma/client';
import {
  authenticate,
  requirePasswordChanged,
  requireRole,
} from '../middleware/auth';
import { validate } from '../middleware/validate';
import * as studioController from '../controllers/studio.controller';
import * as bookingController from '../controllers/booking.controller';
import { idParamSchema } from '../validators/common.validator';
import {
  createBankAccountSchema,
  createBlockedDateSchema,
  updateBankAccountSchema,
  updateStudioSettingsSchema,
} from '../validators/studio.validator';

const router = Router();

router.use(authenticate, requirePasswordChanged, requireRole(UserRole.ADMIN));

router.get('/settings', studioController.getStudioSettings);

router.patch(
  '/settings',
  validate({ body: updateStudioSettingsSchema }),
  studioController.updateStudioSettings
);

router.get('/bank-accounts', studioController.listAdminBankAccounts);

router.post(
  '/bank-accounts',
  validate({ body: createBankAccountSchema }),
  studioController.createBankAccount
);

router.patch(
  '/bank-accounts/:id',
  validate({ params: idParamSchema, body: updateBankAccountSchema }),
  studioController.updateBankAccount
);

router.patch(
  '/bank-accounts/:id/deactivate',
  validate({ params: idParamSchema }),
  studioController.deactivateBankAccount
);

router.patch(
  '/bank-accounts/:id/reactivate',
  validate({ params: idParamSchema }),
  studioController.reactivateBankAccount
);

router.delete(
  '/bank-accounts/:id',
  validate({ params: idParamSchema }),
  studioController.deleteBankAccount
);

router.get('/availability/blocked-dates', studioController.listBlockedDates);

router.post(
  '/availability/blocked-dates',
  validate({ body: createBlockedDateSchema }),
  studioController.addBlockedDate
);

router.delete(
  '/availability/blocked-dates/:id',
  validate({ params: idParamSchema }),
  studioController.removeBlockedDate
);

router.get('/appointments', bookingController.listAppointmentsCalendar);

router.delete(
  '/appointments/:id',
  validate({ params: idParamSchema }),
  bookingController.deleteAppointment
);

export default router;
