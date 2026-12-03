import { z } from 'zod';

export const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(128, 'Password must not exceed 128 characters.')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter.')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter.')
  .regex(/[0-9]/, 'Password must contain at least one digit.');

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required.').max(150),
    email: z.string().trim().email('Valid email is required.').max(190).toLowerCase(),
    phone: z.string().trim().min(7).max(30).optional(),
    password: strongPasswordSchema,
    address: z.string().trim().max(255).optional(),
    preferredContactMethod: z.string().trim().max(30).optional(),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().email('Valid email is required.').max(190).toLowerCase(),
    password: z.string().min(1, 'Password is required.').max(128),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.').max(128),
    newPassword: strongPasswordSchema,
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
    newPassword: strongPasswordSchema,
  })
  .strict();
