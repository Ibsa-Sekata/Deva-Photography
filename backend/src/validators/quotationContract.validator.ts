import { QuotationStatus } from '@prisma/client';
import { z } from 'zod';

const positiveQty = z.number().finite().positive('Quantity must be greater than 0.');
const nonNegMoney = z.number().finite().min(0, 'Amount cannot be negative.').max(9999999999.99);
const positiveId = z
  .string()
  .trim()
  .regex(/^[1-9]\d*$/, 'Invalid booking ID.')
  .transform((val) => BigInt(val));

export const listAdminQuotationsQuerySchema = z.object({
  status: z.nativeEnum(QuotationStatus).optional(),
  bookingId: positiveId.optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const createQuotationSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            description: z.string().trim().min(2).max(255),
            quantity: positiveQty,
            unitPrice: nonNegMoney,
          })
          .strict()
      )
      .min(1, 'At least one quotation line item is required.'),
    discountAmount: nonNegMoney.default(0),
    taxAmount: nonNegMoney.default(0),
    terms: z.string().trim().max(4000).nullable().optional(),
    validUntil: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'validUntil must use YYYY-MM-DD format.')
      .nullable()
      .optional(),
    sendImmediately: z.boolean().default(true),
  })
  .strict();

export const respondQuotationSchema = z
  .object({
    decision: z.enum(['ACCEPT', 'REJECT']),
  })
  .strict();

export const upsertContractSchema = z
  .object({
    contractText: z.string().trim().min(10, 'Contract text must be at least 10 characters.'),
    sendImmediately: z.boolean().default(true),
  })
  .strict();

export const respondContractSchema = z
  .object({
    decision: z.enum(['ACCEPT', 'DECLINE']),
  })
  .strict();

export type CreateQuotationInput = z.infer<typeof createQuotationSchema>;
export type ListAdminQuotationsQuery = z.infer<typeof listAdminQuotationsQuerySchema>;
export type RespondQuotationInput = z.infer<typeof respondQuotationSchema>;
export type UpsertContractInput = z.infer<typeof upsertContractSchema>;
export type RespondContractInput = z.infer<typeof respondContractSchema>;
