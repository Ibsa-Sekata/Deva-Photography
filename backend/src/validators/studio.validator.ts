import { z } from 'zod';

const ALLOWED_RECEIPT_FORMATS = ['JPG', 'JPEG', 'PNG', 'PDF', 'WEBP'] as const;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export const updateStudioSettingsSchema = z
  .object({
    studioName: z.string().trim().min(2).max(150).optional(),
    studioPhone: z.string().trim().max(30).nullable().optional(),
    studioEmail: z.string().trim().email('Valid studio email is required.').max(190).nullable().optional(),
    studioAddress: z.string().trim().max(255).nullable().optional(),
    depositPercentage: z
      .number()
      .finite()
      .min(0, 'Deposit percentage must be between 0 and 100.')
      .max(100, 'Deposit percentage must be between 0 and 100.')
      .optional(),
    currencyCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'Currency code must be a 3-letter ISO code (e.g., ETB).')
      .optional(),
    maxReceiptSizeMb: z.number().int().min(1).max(50).optional(),
    maxPhotoSizeMb: z.number().int().min(1).max(100).optional(),
    acceptedReceiptFormats: z
      .array(
        z
          .string()
          .trim()
          .toUpperCase()
          .refine(
            (val): val is (typeof ALLOWED_RECEIPT_FORMATS)[number] =>
              (ALLOWED_RECEIPT_FORMATS as readonly string[]).includes(val),
            'Unsupported receipt format.'
          )
      )
      .min(1, 'At least one accepted receipt format is required.')
      .transform((arr) => Array.from(new Set(arr)))
      .optional(),
    includedRevisionRounds: z.number().int().min(0).max(50).optional(),
    paymentReviewTargetHours: z.number().int().min(1).max(720).optional(),
    workingDays: z
      .array(z.number().int().min(0).max(6))
      .min(1, 'At least one studio working day is required.')
      .transform((arr) => Array.from(new Set(arr)).sort((a, b) => a - b))
      .optional(),
    workStartTime: z.string().trim().regex(TIME_RE, 'Use HH:MM 24-hour format.').optional(),
    workEndTime: z.string().trim().regex(TIME_RE, 'Use HH:MM 24-hour format.').optional(),
    defaultAppointmentDurationMinutes: z.number().int().min(15).max(720).optional(),
    maxConcurrentBookings: z.number().int().min(1).max(20).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one setting field must be provided.',
  })
  .refine(
    (data) => {
      if (data.workStartTime && data.workEndTime) {
        return data.workStartTime < data.workEndTime;
      }
      return true;
    },
    {
      message: 'Working end time must be after start time.',
      path: ['workEndTime'],
    }
  );

export const createBlockedDateSchema = z
  .object({
    blockedDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'blockedDate must use YYYY-MM-DD format.'),
    reason: z.string().trim().max(255).nullable().optional(),
  })
  .strict();

export const createBankAccountSchema = z
  .object({
    bankName: z.string().trim().min(2, 'Bank name is required.').max(120),
    accountHolder: z.string().trim().min(2, 'Account holder name is required.').max(180),
    accountNumber: z.string().trim().min(3, 'Account number is required.').max(80),
    branchName: z.string().trim().max(120).nullable().optional(),
    instructions: z.string().trim().max(1000).nullable().optional(),
    isActive: z.boolean().optional().default(true),
  })
  .strict();

export const updateBankAccountSchema = z
  .object({
    bankName: z.string().trim().min(2).max(120).optional(),
    accountHolder: z.string().trim().min(2).max(180).optional(),
    accountNumber: z.string().trim().min(3).max(80).optional(),
    branchName: z.string().trim().max(120).nullable().optional(),
    instructions: z.string().trim().max(1000).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided.',
  });

export type UpdateStudioSettingsInput = z.infer<typeof updateStudioSettingsSchema>;
export type CreateBlockedDateInput = z.infer<typeof createBlockedDateSchema>;
export type CreateBankAccountInput = z.infer<typeof createBankAccountSchema>;
export type UpdateBankAccountInput = z.infer<typeof updateBankAccountSchema>;
