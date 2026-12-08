import { UserRole } from '@prisma/client';
import { Router } from 'express';
import * as expenseController from '../controllers/expense.controller';
import {
  authenticate,
  requirePasswordChanged,
  requireRole,
} from '../middleware/auth';
import { sensitiveActionRateLimiter } from '../middleware/rateLimiter';
import { validate } from '../middleware/validate';
import { receiptUploadMiddleware } from '../utils/upload';
import { idParamSchema } from '../validators/common.validator';
import {
  createExpenseSchema,
  listExpensesQuerySchema,
  updateExpenseSchema,
  voidExpenseSchema,
} from '../validators/expense.validator';

const router = Router();

router.use(authenticate, requirePasswordChanged, requireRole(UserRole.ADMIN));

router.get(
  '/',
  validate({ query: listExpensesQuerySchema }),
  expenseController.listExpenses
);

router.get(
  '/:id',
  validate({ params: idParamSchema }),
  expenseController.getExpense
);

router.post(
  '/',
  sensitiveActionRateLimiter,
  receiptUploadMiddleware.single('receipt'),
  validate({ body: createExpenseSchema }),
  expenseController.createExpense
);

router.patch(
  '/:id',
  sensitiveActionRateLimiter,
  validate({ params: idParamSchema }),
  receiptUploadMiddleware.single('receipt'),
  validate({ body: updateExpenseSchema }),
  expenseController.updateExpense
);

router.patch(
  '/:id/void',
  validate({ params: idParamSchema, body: voidExpenseSchema }),
  expenseController.voidExpense
);

router.get(
  '/:id/receipt/download',
  validate({ params: idParamSchema }),
  expenseController.downloadExpenseReceipt
);

router.delete(
  '/:id',
  validate({ params: idParamSchema }),
  expenseController.deleteExpense
);

export default router;
