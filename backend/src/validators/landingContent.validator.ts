import { z } from 'zod';

export const PORTFOLIO_CATEGORIES = [
  'Weddings',
  'Couples',
  'Portraits',
  'Family',
  'Graduation',
  'Events',
  'Studio',
  'Creative',
] as const;

const positiveId = z
  .union([z.number().int().positive(), z.string().trim().regex(/^[1-9]\d*$/)])
  .transform((val) => BigInt(val));

const booleanLike = z.union([
  z.boolean(),
  z
    .string()
    .trim()
    .toLowerCase()
    .refine((v) => v === 'true' || v === 'false', 'Must be true or false.')
    .transform((v) => v === 'true'),
]);

export const createPortfolioItemSchema = z
  .object({
    title: z.string().trim().min(2, 'Portfolio title is required.').max(150),
    subtitle: z.string().trim().max(255).nullable().optional(),
    category: z.enum(PORTFOLIO_CATEGORIES).default('Studio'),
    altText: z.string().trim().max(255).nullable().optional(),
    objectPosition: z
      .string()
      .trim()
      .max(60)
      .regex(/^[a-zA-Z0-9_\[\]% -]+$/, 'Invalid focal point class.')
      .default('object-center'),
    naturalOrientation: z.enum(['landscape', 'portrait']).default('landscape'),
    displayOrder: z.coerce.number().int().min(0).max(10000).optional(),
    isActive: booleanLike.default(true),
  })
  .strict();

export const updatePortfolioItemSchema = z
  .object({
    title: z.string().trim().min(2, 'Portfolio title must be at least 2 characters.').max(150).optional(),
    subtitle: z.string().trim().max(255).nullable().optional(),
    category: z.enum(PORTFOLIO_CATEGORIES).optional(),
    altText: z.string().trim().max(255).nullable().optional(),
    objectPosition: z
      .string()
      .trim()
      .max(60)
      .regex(/^[a-zA-Z0-9_\[\]% -]+$/, 'Invalid focal point class.')
      .optional(),
    naturalOrientation: z.enum(['landscape', 'portrait']).optional(),
    displayOrder: z.coerce.number().int().min(0).max(10000).optional(),
    isActive: booleanLike.optional(),
  })
  .strict();

export const reorderPortfolioSchema = z
  .object({
    orderedIds: z.array(positiveId).min(1, 'At least one portfolio item ID is required.').max(200),
  })
  .strict();

export const updateServiceImageMetaSchema = z
  .object({
    imageAlt: z.string().trim().max(255).nullable().optional(),
  })
  .strict();

export type CreatePortfolioItemInput = z.infer<typeof createPortfolioItemSchema>;
export type UpdatePortfolioItemInput = z.infer<typeof updatePortfolioItemSchema>;
export type ReorderPortfolioInput = z.infer<typeof reorderPortfolioSchema>;
export type UpdateServiceImageMetaInput = z.infer<typeof updateServiceImageMetaSchema>;
