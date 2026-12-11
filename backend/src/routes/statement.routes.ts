import { Router } from 'express';
import { UserRole } from '@prisma/client';
import {
  authenticate,
  requirePasswordChanged,
  requireRole,
} from '../middleware/auth';
import { validate } from '../middleware/validate';
import * as stController from '../controllers/statementDocument.controller';
import * as bookingController from '../controllers/booking.controller';
import { bookingIdParamSchema, idParamSchema } from '../validators/common.validator';
import { createBookingStatementSchema } from '../validators/statementDelivery.validator';

export const statementRouter = Router();

statementRouter.get(
  '/statements',
  authenticate,
  requirePasswordChanged,
  requireRole(UserRole.CUSTOMER),
  stController.listMyStatements
);

statementRouter.get(
  '/statements/:id/pdf',
  authenticate,
  requirePasswordChanged,
  requireRole(UserRole.CUSTOMER, UserRole.ADMIN),
  validate({ params: idParamSchema }),
  stController.downloadStatementPdf
);

statementRouter.get(
  '/quotations/:id/pdf',
  authenticate,
  requirePasswordChanged,
  requireRole(UserRole.CUSTOMER, UserRole.ADMIN),
  validate({ params: idParamSchema }),
  stController.downloadQuotationPdf
);

statementRouter.get(
  '/invoices/:id/pdf',
  authenticate,
  requirePasswordChanged,
  requireRole(UserRole.CUSTOMER, UserRole.ADMIN),
  validate({ params: idParamSchema }),
  stController.downloadInvoicePdf
);

statementRouter.get(
  '/bookings/:id/summary/pdf',
  authenticate,
  requirePasswordChanged,
  requireRole(UserRole.CUSTOMER, UserRole.ADMIN),
  validate({ params: idParamSchema }),
  bookingController.downloadBookingSummaryPdf
);

export const adminStatementRouter = Router();
adminStatementRouter.use(
  authenticate,
  requirePasswordChanged,
  requireRole(UserRole.ADMIN)
);

adminStatementRouter.get('/statements', stController.listAdminStatements);

adminStatementRouter.post(
  '/bookings/:bookingId/statements',
  validate({ params: bookingIdParamSchema, body: createBookingStatementSchema }),
  stController.issueStatement
);

adminStatementRouter.patch(
  '/statements/:id/supersede',
  validate({ params: idParamSchema }),
  stController.supersedeStatement
);

adminStatementRouter.delete(
  '/statements/:id',
  validate({ params: idParamSchema }),
  stController.deleteStatement
);
