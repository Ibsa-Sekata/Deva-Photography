import { BookingStatus, BookingType } from '@prisma/client';
import { z } from 'zod';

const positiveId = z
  .union([z.number().int().positive(), z.string().trim().regex(/^[1-9]\d*$/)])
  .transform((val) => BigInt(val));

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

export const createBookingSchema = z
  .object({
    serviceId: positiveId,
    requestedDate: z
      .string()
      .trim()
      .regex(DATE_RE, 'requestedDate must use YYYY-MM-DD format.'),
    requestedStartTime: z
      .string()
      .trim()
      .regex(TIME_RE, 'requestedStartTime must use HH:MM format.')
      .nullable()
      .optional(),
    durationMinutes: z.number().int().min(15).max(720).nullable().optional(),
    location: z.string().trim().max(255).nullable().optional(),
    customerRequirements: z.string().trim().max(4000).nullable().optional(),
    bookingType: z.nativeEnum(BookingType).default(BookingType.STANDARD),
    submitImmediately: z.boolean().default(true),
  })
  .strict();

export const listBookingsQuerySchema = z.object({
  status: z.nativeEnum(BookingStatus).optional(),
  bookingType: z.nativeEnum(BookingType).optional(),
  search: z.string().trim().max(120).optional(),
  date: z.string().trim().regex(DATE_RE).optional(),
  fromDate: z.string().trim().regex(DATE_RE).optional(),
  toDate: z.string().trim().regex(DATE_RE).optional(),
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

export const adminProposeDateSchema = z
  .object({
    proposedDate: z
      .string()
      .trim()
      .regex(DATE_RE, 'proposedDate must use YYYY-MM-DD format.'),
    proposedStartTime: z
      .string()
      .trim()
      .regex(TIME_RE, 'proposedStartTime must use HH:MM format.')
      .nullable()
      .optional(),
    durationMinutes: z.number().int().min(15).max(720).nullable().optional(),
    proposalNotes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export const customerRespondProposalSchema = z
  .object({
    decision: z.enum(['ACCEPT', 'DECLINE']),
    notes: z.string().trim().max(1000).nullable().optional(),
  })
  .strict();

export const adminRescheduleBookingSchema = z
  .object({
    requestedDate: z
      .string()
      .trim()
      .regex(DATE_RE, 'requestedDate must use YYYY-MM-DD format.'),
    requestedStartTime: z
      .string()
      .trim()
      .regex(TIME_RE, 'requestedStartTime must use HH:MM format.')
      .nullable()
      .optional(),
    durationMinutes: z.number().int().min(15).max(720).nullable().optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export const adminBookingNotesSchema = z
  .object({
    internalNotes: z.string().trim().max(4000).nullable(),
  })
  .strict();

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

export const adminUpdateAgreedPriceSchema = z
  .object({
    agreedPrice: z.number().finite().min(0, 'Agreed price cannot be negative.').max(9999999999.99),
    notes: z.string().trim().max(2000).optional(),
  })
  .strict();

export const adminSetFinalPriceSchema = z
  .object({
    quantity: z
      .number()
      .int('Quantity must be a whole number.')
      .min(1, 'Quantity must be at least 1.')
      .max(100000, 'Quantity cannot exceed 100,000.'),
    pricePerItem: z
      .number()
      .finite('Price per item must be a valid number.')
      .min(0, 'Price per item cannot be negative.')
      .max(9999999999.99),
    finalAgreedPrice: z
      .number()
      .finite('Final agreed price must be a valid number.')
      .min(0, 'Final agreed price cannot be negative.')
      .max(9999999999.99)
      .optional(),
    adjustmentReason: z.string().trim().max(2000).nullable().optional(),
    confirm: z.literal(true, {
      errorMap: () => ({
        message: 'Explicit confirmation is required before saving the final price.',
      }),
    }),
  })
  .strict();

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type ListBookingsQuery = z.infer<typeof listBookingsQuerySchema>;
export type AdminBookingDecisionInput = z.infer<typeof adminBookingDecisionSchema>;
export type AdminProposeDateInput = z.infer<typeof adminProposeDateSchema>;
export type CustomerRespondProposalInput = z.infer<typeof customerRespondProposalSchema>;
export type AdminRescheduleBookingInput = z.infer<typeof adminRescheduleBookingSchema>;
export type AdminBookingNotesInput = z.infer<typeof adminBookingNotesSchema>;
export type AdminConfirmBookingInput = z.infer<typeof adminConfirmBookingSchema>;
export type AdminUpdateBookingStatusInput = z.infer<typeof adminUpdateBookingStatusSchema>;
export type AdminUpdateAgreedPriceInput = z.infer<typeof adminUpdateAgreedPriceSchema>;
export type AdminSetFinalPriceInput = z.infer<typeof adminSetFinalPriceSchema>;
