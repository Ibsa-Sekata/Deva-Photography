import {
  AssetType,
  JobStatus,
  PhotoStage,
  RevisionStatus,
  SelectionType,
} from '@prisma/client';
import { z } from 'zod';

const positiveId = z
  .union([z.number().int().positive(), z.string().trim().regex(/^[1-9]\d*$/)])
  .transform((val) => BigInt(val));

const optionalPositiveId = z
  .union([
    z.literal(''),
    z.null(),
    z.undefined(),
    z.number().int().positive(),
    z.string().trim().regex(/^[1-9]\d*$/),
  ])
  .transform((val) => {
    if (val === '' || val === null || val === undefined) return undefined;
    return BigInt(val);
  });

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
    assetType: z
      .enum([AssetType.ORIGINAL, AssetType.PREVIEW, AssetType.FINAL])
      .default(AssetType.PREVIEW),
    caption: z.string().trim().max(255).nullable().optional(),
    category: z.string().trim().max(80).nullable().optional(),
    stage: z.nativeEnum(PhotoStage).optional(),
    parentAssetId: optionalPositiveId,
    revisionRequestId: optionalPositiveId,
    editingNotes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export const uploadEditedVersionBodySchema = z
  .object({
    assetType: z
      .enum([AssetType.PREVIEW, AssetType.FINAL])
      .default(AssetType.PREVIEW),
    stage: z
      .enum([
        PhotoStage.EDITING_IN_PROGRESS,
        PhotoStage.EDITED_UPLOADED,
        PhotoStage.ADMIN_REVIEW,
        PhotoStage.FINAL_APPROVED,
      ])
      .optional(),
    caption: z.string().trim().max(255).nullable().optional(),
    category: z.string().trim().max(80).nullable().optional(),
    editingNotes: z.string().trim().max(2000).nullable().optional(),
    revisionRequestId: optionalPositiveId,
  })
  .strict();

export const updatePhotoStageSchema = z
  .object({
    stage: z.nativeEnum(PhotoStage),
    caption: z.string().trim().max(255).nullable().optional(),
    category: z.string().trim().max(80).nullable().optional(),
    editingNotes: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export const adminReviewPhotoSchema = z
  .object({
    decision: z.enum(['APPROVE', 'REJECT', 'REQUEST_REVISION']),
    reviewNotes: z.string().trim().max(2000).nullable().optional(),
    promoteToFinal: z.boolean().default(false),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (
      (val.decision === 'REJECT' || val.decision === 'REQUEST_REVISION') &&
      (!val.reviewNotes || val.reviewNotes.trim().length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reviewNotes'],
        message: 'A clear reason or correction note (at least 3 characters) is required.',
      });
    }
  });

export const deliverGallerySchema = z
  .object({
    deliveryNotes: z.string().trim().max(2000).nullable().optional(),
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

export const photoVersionParamSchema = z.object({
  photoId: z
    .string()
    .trim()
    .regex(/^[1-9]\d*$/, 'Invalid photo ID.')
    .transform((val) => BigInt(val)),
  versionId: z
    .string()
    .trim()
    .regex(/^[1-9]\d*$/, 'Invalid version ID.')
    .transform((val) => BigInt(val)),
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
export type UploadEditedVersionBodyInput = z.infer<typeof uploadEditedVersionBodySchema>;
export type UpdatePhotoStageInput = z.infer<typeof updatePhotoStageSchema>;
export type AdminReviewPhotoInput = z.infer<typeof adminReviewPhotoSchema>;
export type DeliverGalleryInput = z.infer<typeof deliverGallerySchema>;
export type PublishGalleryInput = z.infer<typeof publishGallerySchema>;
export type PhotoSelectionInput = z.infer<typeof photoSelectionSchema>;
export type CreateRevisionRequestInput = z.infer<typeof createRevisionRequestSchema>;
export type UpdateRevisionStatusInput = z.infer<typeof updateRevisionStatusSchema>;
