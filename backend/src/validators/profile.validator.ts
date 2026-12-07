import { z } from 'zod';

export const updateMyProfileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(150).optional(),
    phone: z.string().trim().min(7).max(30).nullable().optional(),
    telegramUsername: z.string().trim().min(4).max(64).nullable().optional(),
    email: z.string().trim().email('Valid email is required.').max(190).toLowerCase().nullable().optional(),
    address: z.string().trim().max(255).nullable().optional(),
    preferredContactMethod: z.string().trim().max(30).nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one profile field must be provided.',
  });

export type UpdateMyProfileInput = z.infer<typeof updateMyProfileSchema>;
