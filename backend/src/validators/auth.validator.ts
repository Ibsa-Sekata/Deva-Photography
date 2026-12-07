import { z } from 'zod';

export const customerPasswordSchema = z
  .string()
  .min(6, 'Password must be at least 6 characters long.')
  .max(128, 'Password must not exceed 128 characters.');

// Kept exported under strongPasswordSchema as well so existing admin/reset callers remain compatible
export const strongPasswordSchema = customerPasswordSchema;

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required.').max(150),
    phone: z.string().trim().min(7, 'Valid phone number is required.').max(30),
    telegramUsername: z
      .string()
      .trim()
      .min(4, 'Valid Telegram username is required.')
      .max(64),
    password: customerPasswordSchema,
    email: z.string().trim().email('Valid email is required.').max(190).toLowerCase().nullable().optional(),
    address: z.string().trim().max(255).optional(),
    preferredContactMethod: z.string().trim().max(30).optional(),
  })
  .strict();

export const loginSchema = z
  .object({
    phone: z.string().trim().min(3).max(30).optional(),
    email: z.string().trim().min(3).max(190).toLowerCase().optional(),
    identifier: z.string().trim().min(3).max(190).optional(),
    password: z.string().min(1, 'Password is required.').max(128),
  })
  .strict()
  .refine((data) => Boolean(data.phone || data.email || data.identifier), {
    message: 'Phone number is required.',
    path: ['phone'],
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.').max(128),
    newPassword: customerPasswordSchema,
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    email: z.string().trim().email('Valid email is required.').max(190).toLowerCase(),
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(16, 'Valid reset token is required.').max(256),
    newPassword: customerPasswordSchema,
  })
  .strict();
