import { UserRole } from '@prisma/client';
import { Router } from 'express';
import * as reportController from '../controllers/report.controller';
import {
  authenticate,
  requirePasswordChanged,
  requireRole,
} from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  csvExportQuerySchema,
  reportFilterQuerySchema,
} from '../validators/report.validator';

const router = Router();

router.use(authenticate, requirePasswordChanged, requireRole(UserRole.ADMIN));

router.get(
  '/overview',
  validate({ query: reportFilterQuerySchema }),
  reportController.getOverview
);

router.get(
  '/financial',
  validate({ query: reportFilterQuerySchema }),
  reportController.getFinancial
);

router.get(
  '/bookings',
  validate({ query: reportFilterQuerySchema }),
  reportController.getBookings
);

router.get(
  '/expenses',
  validate({ query: reportFilterQuerySchema }),
  reportController.getExpenses
);

router.get(
  '/photographers',
  validate({ query: reportFilterQuerySchema }),
  reportController.getPhotographers
);

router.get(
  '/customers',
  validate({ query: reportFilterQuerySchema }),
  reportController.getCustomers
);

router.get(
  '/deliveries',
  validate({ query: reportFilterQuerySchema }),
  reportController.getDeliveries
);

router.get(
  '/services',
  validate({ query: reportFilterQuerySchema }),
  reportController.getServicesPopularity
);

router.get(
  '/customer-history',
  validate({ query: reportFilterQuerySchema }),
  reportController.getCustomerHistory
);

router.get(
  '/export/csv',
  validate({ query: csvExportQuerySchema }),
  reportController.exportCsv
);

router.get(
  '/export/pdf',
  validate({ query: reportFilterQuerySchema }),
  reportController.exportPdf
);

export default router;
