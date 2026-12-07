import { z } from 'zod';

export const REPORT_DATE_PRESETS = [
  'today',
  'this_week',
  'this_month',
  'last_month',
  'last_3_months',
  'this_year',
  'all_time',
  'custom',
] as const;

export const CSV_EXPORT_SECTIONS = [
  'financial',
  'bookings',
  'expenses',
  'photographers',
  'deliveries',
  'services',
  'customer-history',
] as const;

export type ReportDatePreset = (typeof REPORT_DATE_PRESETS)[number];
export type CsvExportSection = (typeof CSV_EXPORT_SECTIONS)[number];

const dateStr = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format.');

export const reportFilterQuerySchema = z
  .object({
    preset: z.enum(REPORT_DATE_PRESETS).default('this_month'),
    fromDate: dateStr.optional(),
    toDate: dateStr.optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .superRefine((data, ctx) => {
    if (data.preset === 'custom') {
      if (!data.fromDate || !data.toDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['fromDate'],
          message: 'fromDate and toDate are required when preset is custom.',
        });
      } else if (data.fromDate > data.toDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['toDate'],
          message: 'toDate must be on or after fromDate.',
        });
      }
    }
    if (data.fromDate && data.toDate && data.fromDate > data.toDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['toDate'],
        message: 'toDate must be on or after fromDate.',
      });
    }
  });

export const csvExportQuerySchema = z
  .object({
    section: z.enum(CSV_EXPORT_SECTIONS).default('financial'),
    preset: z.enum(REPORT_DATE_PRESETS).default('this_month'),
    fromDate: dateStr.optional(),
    toDate: dateStr.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.preset === 'custom' && (!data.fromDate || !data.toDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['fromDate'],
        message: 'fromDate and toDate are required for custom date exports.',
      });
    }
    if (data.fromDate && data.toDate && data.fromDate > data.toDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['toDate'],
        message: 'toDate must be on or after fromDate.',
      });
    }
  });

export type ReportFilterQuery = z.infer<typeof reportFilterQuerySchema>;
export type CsvExportQuery = z.infer<typeof csvExportQuerySchema>;
