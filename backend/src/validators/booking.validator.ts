import { BookingStatus, BookingType } from '@prisma/client';
import { z } from 'zod';

const positiveId = z
  .union([z.number().int().positive(), z.string().trim().regex(/^[1-9]\d*$/)])
  .transform((val) => BigInt(val));

export const createBookingSchema = z
  .object({
    serviceId: positiveId,
    packageId: positiveId.nullable().optional(),
    requestedDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'requestedDate must use YYYY-MM-DD format.'),
    requestedStartTime: z
      .string()
      .trim()
      .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, 'requestedStartTime must use HH:MM format.')
      .nullable()
      .optional(),
    location: z.string().trim().max(255).nullable().optional(),
    customerRequirements: z.string().trim().max(4000).nullable().optional(),
    bookingType: z.nativeEnum(BookingType).default(BookingType.STANDARD),
    submitImmediately: z.boolean().default(true),
  })
  .strict();

export const listBookingsQuerySchema = z.object({
  status: z.nativeEnum(BookingStatus).optional(),
  bookingType: z.nativeEnum(BookingType).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const adminBookingDecisionSchema = z
  .object({
    decision: z.enum(['APPROVE', 'REQUIRE_QUOTATION', 'REQUEST_CHANGES', 'REJECT']),
    rejectionReason: z.string().trim().max(2000).optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.decision === 'REJECT' && (!data.rejectionReason || data.rejectionReason.length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rejectionReason'],
        message: 'Rejection reason is required when rejecting a booking.',
      });
    }
    if (data.decision === 'REQUEST_CHANGES' && (!data.notes || data.notes.length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['notes'],
        message: 'Notes are required when requesting booking changes.',
      });
    }
  });

export const adminConfirmBookingSchema = z
  .object({
    waiveDeposit: z.boolean().default(false),
    waiveReason: z.string().trim().max(1000).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.waiveDeposit && (!data.waiveReason || data.waiveReason.length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['waiveReason'],
        message: 'A reason is required when waiving the deposit requirement.',
      });
    }
  });

export const adminUpdateBookingStatusSchema = z
  .object({
    status: z.nativeEnum(BookingStatus),
    notes: z.string().trim().max(2000).optional(),
  })
  .strict();

export const customerCancelBookingSchema = z
  .object({
    reason: z.string().trim().max(1000).optional(),
  })
  .strict();

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type ListBookingsQuery = z.infer<typeof listBookingsQuerySchema>;
export type AdminBookingDecisionInput = z.infer<typeof adminBookingDecisionSchema>;
export type AdminConfirmBookingInput = z.infer<typeof adminConfirmBookingSchema>;
export type AdminUpdateBookingStatusInput = z.infer<typeof adminUpdateBookingStatusSchema>;
