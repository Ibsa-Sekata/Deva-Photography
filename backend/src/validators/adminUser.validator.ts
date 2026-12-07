import { UserRole } from '@prisma/client';
import { z } from 'zod';
import { customerPasswordSchema } from './auth.validator';

export const listUsersQuerySchema = z.object({
  role: z.nativeEnum(UserRole).optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const adminCreateUserSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required.').max(150),
    email: z.string().trim().email('Valid email is required.').max(190).toLowerCase().nullable().optional(),
    phone: z.string().trim().min(7, 'Valid phone number is required.').max(30).nullable().optional(),
    telegramUsername: z.string().trim().min(4).max(64).nullable().optional(),
    password: customerPasswordSchema,
    role: z.enum([UserRole.ADMIN, UserRole.CUSTOMER]).default(UserRole.CUSTOMER),
    mustChangePassword: z.boolean().optional(),
    address: z.string().trim().max(255).nullable().optional(),
    preferredContactMethod: z.string().trim().max(30).nullable().optional(),
    profileNotes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.role === UserRole.ADMIN && !data.email) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['email'],
        message: 'Email address is required for ADMIN accounts.',
      });
    }
    if (data.role === UserRole.CUSTOMER && !data.phone && !data.email) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['phone'],
        message: 'Phone number is required for customer accounts.',
      });
    }
  });

export const adminUpdateUserSchema = z
  .object({
    fullName: z.string().trim().min(2).max(150).optional(),
    email: z.string().trim().email('Valid email is required.').max(190).toLowerCase().nullable().optional(),
    phone: z.string().trim().min(7).max(30).nullable().optional(),
    telegramUsername: z.string().trim().min(4).max(64).nullable().optional(),
    role: z.enum([UserRole.ADMIN, UserRole.CUSTOMER]).optional(),
    mustChangePassword: z.boolean().optional(),
    address: z.string().trim().max(255).nullable().optional(),
    preferredContactMethod: z.string().trim().max(30).nullable().optional(),
    profileNotes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided.',
  });

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type AdminCreateUserInput = z.infer<typeof adminCreateUserSchema>;
export type AdminUpdateUserInput = z.infer<typeof adminUpdateUserSchema>;
