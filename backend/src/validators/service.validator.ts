import { z } from 'zod';

const optionalMoneySchema = z
  .number({ invalid_type_error: 'Price must be a valid number.' })
  .finite('Price must be a finite number.')
  .min(0, 'Price cannot be negative.')
  .max(9999999999.99, 'Price exceeds maximum allowed amount.');

export const listServicesQuerySchema = z.object({
  isActive: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
});

export const createServiceSchema = z
  .object({
    name: z.string().trim().min(2, 'Service name is required.').max(150),
    description: z.string().trim().max(4000).nullable().optional(),
    basePrice: optionalMoneySchema.nullable().optional(),
    durationMinutes: z.number().int().positive('Duration must be greater than 0.').nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const updateServiceSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    description: z.string().trim().max(4000).nullable().optional(),
    basePrice: optionalMoneySchema.nullable().optional(),
    durationMinutes: z.number().int().positive('Duration must be greater than 0.').nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided.',
  });

export const createPackageSchema = z
  .object({
    name: z.string().trim().min(2, 'Package name is required.').max(150),
    description: z.string().trim().max(4000).nullable().optional(),
    price: optionalMoneySchema,
    includedPhotos: z.number().int().min(0, 'Included photos cannot be negative.').nullable().optional(),
    durationMinutes: z.number().int().positive('Duration must be greater than 0.').nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const updatePackageSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    description: z.string().trim().max(4000).nullable().optional(),
    price: optionalMoneySchema.optional(),
    includedPhotos: z.number().int().min(0, 'Included photos cannot be negative.').nullable().optional(),
    durationMinutes: z.number().int().positive('Duration must be greater than 0.').nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided.',
  });

export type CreateServiceInput = z.infer<typeof createServiceSchema>;
export type UpdateServiceInput = z.infer<typeof updateServiceSchema>;
export type CreatePackageInput = z.infer<typeof createPackageSchema>;
export type UpdatePackageInput = z.infer<typeof updatePackageSchema>;
