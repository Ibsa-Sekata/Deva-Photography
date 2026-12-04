import { ExpenseStatus } from '@prisma/client';
import { z } from 'zod';

export const EXPENSE_CATEGORIES = [
  'Equipment purchases',
  'Camera maintenance and repairs',
  'Studio rent',
  'Electricity and utilities',
  'Internet and communication',
  'Staff salaries',
  'Transportation',
  'Photography materials',
  'Printing and photo albums',
  'Marketing and advertising',
  'Software subscriptions',
  'Other expenses',
] as const;

export const EXPENSE_PAYMENT_METHODS = [
  'CASH',
  'BANK_TRANSFER',
  'CARD',
  'MOBILE_MONEY',
  'CHEQUE',
  'OTHER',
] as const;

const amountSchema = z.coerce
  .number({ invalid_type_error: 'Expense amount must be a valid number.' })
  .finite('Expense amount must be finite.')
  .positive('Expense amount must be greater than 0.')
  .max(9999999999.99, 'Expense amount exceeds allowed maximum.');

const optionalTrimmed = (max: number) =>
  z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
    z.string().trim().max(max).nullable().optional()
  );

export const createExpenseSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'Expense title must be at least 2 characters.')
      .max(180, 'Expense title cannot exceed 180 characters.'),
    description: optionalTrimmed(2000),
    category: z.enum(EXPENSE_CATEGORIES, {
      errorMap: () => ({ message: 'Please select a valid expense category.' }),
    }),
    amount: amountSchema,
    expenseDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'expenseDate must use YYYY-MM-DD format.'),
    paymentMethod: z.enum(EXPENSE_PAYMENT_METHODS, {
      errorMap: () => ({ message: 'Please select a valid payment method.' }),
    }),
    referenceNumber: optionalTrimmed(120),
    vendor: optionalTrimmed(160),
  })
  .strict();

export const updateExpenseSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'Expense title must be at least 2 characters.')
      .max(180, 'Expense title cannot exceed 180 characters.')
      .optional(),
    description: optionalTrimmed(2000),
    category: z
      .enum(EXPENSE_CATEGORIES, {
        errorMap: () => ({ message: 'Please select a valid expense category.' }),
      })
      .optional(),
    amount: amountSchema.optional(),
    expenseDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'expenseDate must use YYYY-MM-DD format.')
      .optional(),
    paymentMethod: z
      .enum(EXPENSE_PAYMENT_METHODS, {
        errorMap: () => ({ message: 'Please select a valid payment method.' }),
      })
      .optional(),
    referenceNumber: optionalTrimmed(120),
    vendor: optionalTrimmed(160),
  })
  .strict();

export const voidExpenseSchema = z
  .object({
    voidReason: z
      .string()
      .trim()
      .min(3, 'A void reason (at least 3 characters) is required.')
      .max(1000, 'Void reason cannot exceed 1000 characters.'),
  })
  .strict();

export const listExpensesQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  paymentMethod: z.enum(EXPENSE_PAYMENT_METHODS).optional(),
  status: z.nativeEnum(ExpenseStatus).optional(),
  fromDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'fromDate must use YYYY-MM-DD format.')
    .optional(),
  toDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'toDate must use YYYY-MM-DD format.')
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;
export type VoidExpenseInput = z.infer<typeof voidExpenseSchema>;
export type ListExpensesQuery = z.infer<typeof listExpensesQuerySchema>;
