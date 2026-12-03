import {
  AssetType,
  JobStatus,
  RevisionStatus,
  SelectionType,
} from '@prisma/client';
import { z } from 'zod';

const positiveId = z
  .union([z.number().int().positive(), z.string().trim().regex(/^[1-9]\d*$/)])
  .transform((val) => BigInt(val));

export const createJobSchema = z
  .object({
    scheduledAt: z.string().datetime().nullable().optional(),
    shootNotes: z.string().trim().max(4000).nullable().optional(),
    photographerProfileId: positiveId.optional(),
  })
  .strict();

export const assignPhotographerSchema = z
  .object({
    photographerProfileId: positiveId,
    replaceExisting: z.boolean().default(false),
  })
  .strict();

export const updateJobProgressSchema = z
  .object({
    status: z.enum([
      JobStatus.SCHEDULED,
      JobStatus.IN_PROGRESS,
      JobStatus.EDITING,
      JobStatus.CUSTOMER_REVIEW,
      JobStatus.REVISION,
      JobStatus.COMPLETED,
    ]),
    shootNotes: z.string().trim().max(4000).nullable().optional(),
  })
  .strict();

export const uploadPhotoBodySchema = z
  .object({
    assetType: z.nativeEnum(AssetType).default(AssetType.PREVIEW),
    caption: z.string().trim().max(255).nullable().optional(),
  })
  .strict();

export const publishGallerySchema = z
  .object({
    mode: z.enum(['PREVIEW', 'FINAL']).default('FINAL'),
    title: z.string().trim().min(2).max(180).optional(),
  })
  .strict();

export const photoSelectionSchema = z
  .object({
    selectionType: z.nativeEnum(SelectionType),
  })
  .strict();

export const selectionDeleteParamsSchema = z.object({
  photoId: z
    .string()
    .trim()
    .regex(/^[1-9]\d*$/, 'Invalid photo ID.')
    .transform((val) => BigInt(val)),
  selectionType: z.nativeEnum(SelectionType),
});

export const createRevisionRequestSchema = z
  .object({
    description: z.string().trim().min(5, 'Revision description is required.').max(2000),
  })
  .strict();

export const updateRevisionStatusSchema = z
  .object({
    status: z.enum([
      RevisionStatus.IN_PROGRESS,
      RevisionStatus.COMPLETED,
      RevisionStatus.DECLINED,
    ]),
  })
  .strict();

export type CreateJobInput = z.infer<typeof createJobSchema>;
export type AssignPhotographerInput = z.infer<typeof assignPhotographerSchema>;
export type UpdateJobProgressInput = z.infer<typeof updateJobProgressSchema>;
export type UploadPhotoBodyInput = z.infer<typeof uploadPhotoBodySchema>;
export type PublishGalleryInput = z.infer<typeof publishGallerySchema>;
export type PhotoSelectionInput = z.infer<typeof photoSelectionSchema>;
export type CreateRevisionRequestInput = z.infer<typeof createRevisionRequestSchema>;
export type UpdateRevisionStatusInput = z.infer<typeof updateRevisionStatusSchema>;
