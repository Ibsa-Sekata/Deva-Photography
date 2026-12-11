import { DeliveryChannel, ExternalDeliveryStatus } from '@prisma/client';
import { z } from 'zod';

const positiveId = z
  .union([z.number().int().positive(), z.string().trim().regex(/^[1-9]\d*$/)])
  .transform((val) => BigInt(val));

export const createBookingStatementSchema = z
  .object({
    agreedAmount: z.number().finite().nonnegative().optional(),
    terms: z.string().trim().max(4000).nullable().optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export const upsertExternalDeliverySchema = z
  .object({
    channel: z.nativeEnum(DeliveryChannel).default(DeliveryChannel.TELEGRAM),
    status: z.nativeEnum(ExternalDeliveryStatus).default(ExternalDeliveryStatus.READY),
    deliveredAt: z.string().datetime().nullable().optional(),
    deliveryNotes: z.string().trim().max(2000).nullable().optional(),
    failureReason: z.string().trim().max(2000).nullable().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.status === ExternalDeliveryStatus.FAILED &&
      (!data.failureReason || data.failureReason.trim().length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['failureReason'],
        message: 'A failure reason is required when marking a delivery as FAILED.',
      });
    }
  });

export const customerDeliveryActionSchema = z
  .object({
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export const listDeliveriesQuerySchema = z.object({
  status: z.nativeEnum(ExternalDeliveryStatus).optional(),
  channel: z.nativeEnum(DeliveryChannel).optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const markBookingDeliveredSchema = z
  .object({
    channel: z.nativeEnum(DeliveryChannel).default(DeliveryChannel.TELEGRAM),
    deliveryNotes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export const bookingIdParamOrBody = positiveId;
export type CreateBookingStatementInput = z.infer<typeof createBookingStatementSchema>;
export type UpsertExternalDeliveryInput = z.infer<typeof upsertExternalDeliverySchema>;
export type CustomerDeliveryActionInput = z.infer<typeof customerDeliveryActionSchema>;
export type ListDeliveriesQuery = z.infer<typeof listDeliveriesQuerySchema>;
export type MarkBookingDeliveredInput = z.infer<typeof markBookingDeliveredSchema>;
