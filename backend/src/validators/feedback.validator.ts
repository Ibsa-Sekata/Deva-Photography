import { z } from 'zod';

const positiveBigInt = z
  .union([z.number().int().positive(), z.string().trim().regex(/^[1-9]\d*$/, 'Invalid ID.')])
  .transform((val) => BigInt(val));

export const createFeedbackSchema = z
  .object({
    bookingId: positiveBigInt,
    rating: z
      .number({ invalid_type_error: 'Rating must be a number between 1 and 5.' })
      .int('Rating must be a whole number.')
      .min(1, 'Rating must be between 1 and 5 stars.')
      .max(5, 'Rating must be between 1 and 5 stars.'),
    comment: z
      .string()
      .trim()
      .min(5, 'Please write at least 5 characters in your feedback.')
      .max(2000, 'Feedback comment cannot exceed 2000 characters.'),
  })
  .strict();

export const updateFeedbackSchema = z
  .object({
    rating: z
      .number({ invalid_type_error: 'Rating must be a number between 1 and 5.' })
      .int('Rating must be a whole number.')
      .min(1, 'Rating must be between 1 and 5 stars.')
      .max(5, 'Rating must be between 1 and 5 stars.')
      .optional(),
    comment: z
      .string()
      .trim()
      .min(5, 'Please write at least 5 characters in your feedback.')
      .max(2000, 'Feedback comment cannot exceed 2000 characters.')
      .optional(),
  })
  .strict()
  .refine((data) => data.rating !== undefined || data.comment !== undefined, {
    message: 'Provide a rating or comment to update.',
  });

export const listAdminFeedbackQuerySchema = z.object({
  rating: z.coerce.number().int().min(1).max(5).optional(),
  bookingId: z
    .string()
    .trim()
    .regex(/^[1-9]\d*$/)
    .transform((v) => BigInt(v))
    .optional(),
  bookingNumber: z.string().trim().max(40).optional(),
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
  reviewed: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  hidden: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const adminReviewFeedbackSchema = z
  .object({
    markReviewed: z.boolean().default(true),
    adminResponse: z
      .string()
      .trim()
      .max(2000, 'Response cannot exceed 2000 characters.')
      .nullable()
      .optional(),
  })
  .strict();

export const adminModerateFeedbackSchema = z
  .object({
    isHidden: z.boolean(),
    moderationReason: z.string().trim().max(1000).nullable().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.isHidden && (!data.moderationReason || data.moderationReason.length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['moderationReason'],
        message: 'A moderation reason (min 3 characters) is required when hiding feedback.',
      });
    }
  });

export type CreateFeedbackInput = z.infer<typeof createFeedbackSchema>;
export type UpdateFeedbackInput = z.infer<typeof updateFeedbackSchema>;
export type ListAdminFeedbackQuery = z.infer<typeof listAdminFeedbackQuerySchema>;
export type AdminReviewFeedbackInput = z.infer<typeof adminReviewFeedbackSchema>;
export type AdminModerateFeedbackInput = z.infer<typeof adminModerateFeedbackSchema>;
