import { z } from 'zod';

const optionalPositiveId = z
  .string()
  .trim()
  .regex(/^[1-9]\d*$/, 'Invalid ID filter.')
  .transform((val) => BigInt(val))
  .optional();

const dateStr = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format.');

export const listAuditLogsQuerySchema = z
  .object({
    userId: optionalPositiveId,
    action: z.string().trim().min(1).max(100).optional(),
    entityType: z.string().trim().min(1).max(80).optional(),
    entityId: optionalPositiveId,
    fromDate: dateStr.optional(),
    toDate: dateStr.optional(),
    search: z.string().trim().max(120).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(25),
  })
  .superRefine((data, ctx) => {
    if (data.fromDate && data.toDate && data.fromDate > data.toDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['toDate'],
        message: 'toDate must be on or after fromDate.',
      });
    }
  });

export type ListAuditLogsQuery = z.infer<typeof listAuditLogsQuerySchema>;
