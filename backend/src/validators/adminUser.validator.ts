import { UserRole } from '@prisma/client';
import { z } from 'zod';
import { strongPasswordSchema } from './auth.validator';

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
    email: z.string().trim().email('Valid email is required.').max(190).toLowerCase(),
    phone: z.string().trim().min(7).max(30).nullable().optional(),
    password: strongPasswordSchema,
    role: z.nativeEnum(UserRole),
    mustChangePassword: z.boolean().optional(),
    // Optional customer profile fields
    address: z.string().trim().max(255).nullable().optional(),
    preferredContactMethod: z.string().trim().max(30).nullable().optional(),
    profileNotes: z.string().trim().max(2000).nullable().optional(),
    // Optional photographer profile fields
    specialization: z.string().trim().max(150).nullable().optional(),
    bio: z.string().trim().max(2000).nullable().optional(),
    availabilityNotes: z.string().trim().max(1000).nullable().optional(),
  })
  .strict();

export const adminUpdateUserSchema = z
  .object({
    fullName: z.string().trim().min(2).max(150).optional(),
    phone: z.string().trim().min(7).max(30).nullable().optional(),
    role: z.nativeEnum(UserRole).optional(),
    mustChangePassword: z.boolean().optional(),
    // Customer profile fields
    address: z.string().trim().max(255).nullable().optional(),
    preferredContactMethod: z.string().trim().max(30).nullable().optional(),
    profileNotes: z.string().trim().max(2000).nullable().optional(),
    // Photographer profile fields
    specialization: z.string().trim().max(150).nullable().optional(),
    bio: z.string().trim().max(2000).nullable().optional(),
    availabilityNotes: z.string().trim().max(1000).nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided.',
  });

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type AdminCreateUserInput = z.infer<typeof adminCreateUserSchema>;
export type AdminUpdateUserInput = z.infer<typeof adminUpdateUserSchema>;
