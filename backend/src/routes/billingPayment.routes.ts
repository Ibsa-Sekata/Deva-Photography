import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { authenticate, requirePasswordChanged, requireRole } from '../middleware/auth';
import { sensitiveActionRateLimiter } from '../middleware/rateLimiter';
import { validate } from '../middleware/validate';
import { receiptUploadMiddleware } from '../utils/upload';
import * as billingController from '../controllers/billingPayment.controller';
import {
  bookingIdParamSchema,
  idParamSchema,
  invoiceIdParamSchema,
  paymentReceiptParamsSchema,
} from '../validators/common.validator';
import {
  createInvoiceSchema,
  createPaymentClaimSchema,
  listAdminPaymentsQuerySchema,
  listInvoicesQuerySchema,
  reversePaymentSchema,
  verifyPaymentSchema,
  voidInvoiceSchema,
} from '../validators/billingPayment.validator';

export const billingPaymentRouter = Router();

billingPaymentRouter.use(authenticate, requirePasswordChanged);

billingPaymentRouter.get(
  '/invoices',
  requireRole(UserRole.CUSTOMER),
  validate({ query: listInvoicesQuerySchema }),
  billingController.listMyInvoices
);

billingPaymentRouter.get(
  '/invoices/:id',
  requireRole(UserRole.CUSTOMER),
  validate({ params: idParamSchema }),
  billingController.getMyInvoice
);

billingPaymentRouter.post(
  '/invoices/:invoiceId/payments',
  requireRole(UserRole.CUSTOMER),
  sensitiveActionRateLimiter,
  validate({ params: invoiceIdParamSchema }),
  receiptUploadMiddleware.single('receipt'),
  validate({ body: createPaymentClaimSchema }),
  billingController.submitPaymentClaim
);

billingPaymentRouter.get(
  '/payments',
  requireRole(UserRole.CUSTOMER),
  validate({ query: listAdminPaymentsQuerySchema }),
  billingController.listMyPayments
);

billingPaymentRouter.post(
  '/payments/:id/receipt',
  requireRole(UserRole.CUSTOMER),
  sensitiveActionRateLimiter,
  validate({ params: idParamSchema }),
  receiptUploadMiddleware.single('receipt'),
  billingController.uploadPaymentReceipt
);

billingPaymentRouter.get(
  '/payments/:paymentId/receipts/:receiptId/download',
  requireRole(UserRole.CUSTOMER, UserRole.ADMIN),
  validate({ params: paymentReceiptParamsSchema }),
  billingController.downloadReceipt
);

export const adminBillingPaymentRouter = Router();

adminBillingPaymentRouter.use(
  authenticate,
  requirePasswordChanged,
  requireRole(UserRole.ADMIN)
);

adminBillingPaymentRouter.post(
  '/bookings/:bookingId/invoices',
  validate({ params: bookingIdParamSchema, body: createInvoiceSchema }),
  billingController.createInvoice
);

adminBillingPaymentRouter.get(
  '/invoices',
  validate({ query: listInvoicesQuerySchema }),
  billingController.listAdminInvoices
);

adminBillingPaymentRouter.get(
  '/invoices/:id',
  validate({ params: idParamSchema }),
  billingController.getAdminInvoice
);

adminBillingPaymentRouter.get(
  '/invoices/:id/delete-summary',
  validate({ params: idParamSchema }),
  billingController.getInvoiceDeleteSummary
);

adminBillingPaymentRouter.get(
  '/payments/:id/delete-summary',
  validate({ params: idParamSchema }),
  billingController.getPaymentDeleteSummary
);

adminBillingPaymentRouter.get(
  '/payments',
  validate({ query: listAdminPaymentsQuerySchema }),
  billingController.listAdminPayments
);

adminBillingPaymentRouter.post(
  '/payments/:id/verify',
  sensitiveActionRateLimiter,
  validate({ params: idParamSchema, body: verifyPaymentSchema }),
  billingController.verifyPayment
);

adminBillingPaymentRouter.delete(
  '/invoices/:id',
  validate({ params: idParamSchema }),
  billingController.deleteInvoice
);

adminBillingPaymentRouter.patch(
  '/invoices/:id/void',
  validate({ params: idParamSchema, body: voidInvoiceSchema }),
  billingController.voidInvoice
);

adminBillingPaymentRouter.delete(
  '/payments/:id',
  validate({ params: idParamSchema }),
  billingController.deletePayment
);

adminBillingPaymentRouter.post(
  '/payments/:id/reverse',
  sensitiveActionRateLimiter,
  validate({ params: idParamSchema, body: reversePaymentSchema }),
  billingController.reversePayment
);
