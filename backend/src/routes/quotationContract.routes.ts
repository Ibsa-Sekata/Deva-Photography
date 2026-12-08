import { Router } from 'express';
import { UserRole } from '@prisma/client';
import {
  authenticate,
  requirePasswordChanged,
  requireRole,
} from '../middleware/auth';
import { validate } from '../middleware/validate';
import * as qcController from '../controllers/quotationContract.controller';
import { bookingIdParamSchema, idParamSchema } from '../validators/common.validator';
import {
  createQuotationSchema,
  listAdminQuotationsQuerySchema,
  respondContractSchema,
  respondQuotationSchema,
  upsertContractSchema,
} from '../validators/quotationContract.validator';

export const quotationContractRouter = Router();

quotationContractRouter.use(authenticate, requirePasswordChanged);

quotationContractRouter.get(
  '/bookings/:bookingId/quotations',
  requireRole(UserRole.CUSTOMER, UserRole.ADMIN),
  validate({ params: bookingIdParamSchema }),
  qcController.listBookingQuotations
);

quotationContractRouter.post(
  '/quotations/:id/respond',
  requireRole(UserRole.CUSTOMER),
  validate({ params: idParamSchema, body: respondQuotationSchema }),
  qcController.respondToQuotation
);

quotationContractRouter.get(
  '/bookings/:bookingId/contract',
  requireRole(UserRole.CUSTOMER, UserRole.ADMIN),
  validate({ params: bookingIdParamSchema }),
  qcController.getBookingContract
);

quotationContractRouter.post(
  '/contracts/:id/respond',
  requireRole(UserRole.CUSTOMER),
  validate({ params: idParamSchema, body: respondContractSchema }),
  qcController.respondToContract
);

export const adminQuotationContractRouter = Router();

adminQuotationContractRouter.use(
  authenticate,
  requirePasswordChanged,
  requireRole(UserRole.ADMIN)
);

adminQuotationContractRouter.get(
  '/quotations',
  validate({ query: listAdminQuotationsQuerySchema }),
  qcController.listAdminQuotations
);

adminQuotationContractRouter.get(
  '/bookings/:bookingId/quotations',
  validate({ params: bookingIdParamSchema }),
  qcController.listBookingQuotations
);

adminQuotationContractRouter.post(
  '/bookings/:bookingId/quotations',
  validate({ params: bookingIdParamSchema, body: createQuotationSchema }),
  qcController.createQuotation
);

adminQuotationContractRouter.patch(
  '/quotations/:id/send',
  validate({ params: idParamSchema }),
  qcController.sendQuotation
);

adminQuotationContractRouter.get(
  '/bookings/:bookingId/contract',
  validate({ params: bookingIdParamSchema }),
  qcController.getBookingContract
);

adminQuotationContractRouter.post(
  '/bookings/:bookingId/contract',
  validate({ params: bookingIdParamSchema, body: upsertContractSchema }),
  qcController.upsertContract
);

adminQuotationContractRouter.patch(
  '/contracts/:id/send',
  validate({ params: idParamSchema }),
  qcController.sendContract
);

adminQuotationContractRouter.delete(
  '/quotations/:id',
  validate({ params: idParamSchema }),
  qcController.deleteQuotation
);

adminQuotationContractRouter.delete(
  '/contracts/:id',
  validate({ params: idParamSchema }),
  qcController.deleteContract
);
