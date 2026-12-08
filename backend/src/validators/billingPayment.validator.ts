import { InvoiceStatus, PaymentStatus, VerificationDecision } from '@prisma/client';
import { z } from 'zod';

const nonNegMoney = z.number().finite().min(0).max(9999999999.99);

export const createInvoiceSchema = z
  .object({
    subtotal: nonNegMoney.optional(),
    discountAmount: nonNegMoney.default(0),
    taxAmount: nonNegMoney.default(0),
    dueDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'dueDate must use YYYY-MM-DD format.')
      .nullable()
      .optional(),
    issueImmediately: z.boolean().default(true),
  })
  .strict();

export const listInvoicesQuerySchema = z.object({
  status: z.nativeEnum(InvoiceStatus).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const createPaymentClaimSchema = z
  .object({
    amount: z.coerce
      .number({ invalid_type_error: 'Payment amount must be a valid number.' })
      .finite()
      .positive('Payment amount must be greater than 0.')
      .max(9999999999.99),
    bankName: z.string().trim().min(2, 'Bank name is required.').max(120),
    transactionReference: z
      .string()
      .trim()
      .min(2, 'Transaction reference is required.')
      .max(120),
    transferDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'transferDate must use YYYY-MM-DD format.'),
  })
  .strict();

export const listAdminPaymentsQuerySchema = z.object({
  status: z.nativeEnum(PaymentStatus).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const verifyPaymentSchema = z
  .object({
    decision: z.nativeEnum(VerificationDecision),
    bankChecked: z.boolean(),
    notes: z.string().trim().max(2000).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.decision === VerificationDecision.APPROVED && !data.bankChecked) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['bankChecked'],
        message: 'Admin must confirm bank records were checked before approving a payment.',
      });
    }
    if (
      (data.decision === VerificationDecision.REJECTED ||
        data.decision === VerificationDecision.REQUEST_RESUBMISSION) &&
      (!data.notes || data.notes.length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['notes'],
        message: 'A reason/note is required when rejecting or requesting resubmission.',
      });
    }
  });

export const voidInvoiceSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(3, 'A reason is required to void an issued invoice.')
      .max(1000),
  })
  .strict();

export const reversePaymentSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(5, 'A clear audit reason (minimum 5 characters) is required to reverse a verified payment.')
      .max(1000),
  })
  .strict();

export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type ListInvoicesQuery = z.infer<typeof listInvoicesQuerySchema>;
export type CreatePaymentClaimInput = z.infer<typeof createPaymentClaimSchema>;
export type ListAdminPaymentsQuery = z.infer<typeof listAdminPaymentsQuerySchema>;
export type VerifyPaymentInput = z.infer<typeof verifyPaymentSchema>;
export type VoidInvoiceInput = z.infer<typeof voidInvoiceSchema>;
export type ReversePaymentInput = z.infer<typeof reversePaymentSchema>;
