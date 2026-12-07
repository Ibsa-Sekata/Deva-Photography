import { Router } from 'express';
import { UserRole } from '@prisma/client';
import {
  authenticate,
  requirePasswordChanged,
  requireRole,
} from '../middleware/auth';
import { mediaUploadRateLimiter } from '../middleware/rateLimiter';
import { validate } from '../middleware/validate';
import { photoUploadMiddleware } from '../utils/upload';
import * as jgController from '../controllers/jobGallery.controller';
import {
  bookingIdParamSchema,
  idParamSchema,
  jobIdParamSchema,
  photoIdParamSchema,
} from '../validators/common.validator';
import {
  adminReviewPhotoSchema,
  assignPhotographerSchema,
  createJobSchema,
  createRevisionRequestSchema,
  deliverGallerySchema,
  photoSelectionSchema,
  photoVersionParamSchema,
  publishGallerySchema,
  selectionDeleteParamsSchema,
  updateJobProgressSchema,
  updatePhotoStageSchema,
  updateRevisionStatusSchema,
  uploadEditedVersionBodySchema,
  uploadPhotoBodySchema,
} from '../validators/jobGallery.validator';

export const jobGalleryRouter = Router();

jobGalleryRouter.use(authenticate, requirePasswordChanged);

// Photographer job routes
jobGalleryRouter.get(
  '/photographer/jobs',
  requireRole(UserRole.PHOTOGRAPHER),
  jgController.listPhotographerJobs
);

jobGalleryRouter.get(
  '/photographer/jobs/:id',
  requireRole(UserRole.PHOTOGRAPHER),
  validate({ params: idParamSchema }),
  jgController.getPhotographerJob
);

jobGalleryRouter.patch(
  '/photographer/jobs/:id/progress',
  requireRole(UserRole.PHOTOGRAPHER),
  validate({ params: idParamSchema, body: updateJobProgressSchema }),
  jgController.updateJobProgress
);

// Job photo upload (single & multi-file batch) & listing (assigned PHOTOGRAPHER or ADMIN)
jobGalleryRouter.post(
  '/jobs/:jobId/photos',
  requireRole(UserRole.PHOTOGRAPHER, UserRole.ADMIN),
  mediaUploadRateLimiter,
  validate({ params: jobIdParamSchema }),
  photoUploadMiddleware.single('photo'),
  validate({ body: uploadPhotoBodySchema }),
  jgController.uploadJobPhoto
);

jobGalleryRouter.post(
  '/jobs/:jobId/photos/batch',
  requireRole(UserRole.PHOTOGRAPHER, UserRole.ADMIN),
  mediaUploadRateLimiter,
  validate({ params: jobIdParamSchema }),
  photoUploadMiddleware.array('photos', 30),
  validate({ body: uploadPhotoBodySchema }),
  jgController.uploadJobPhotosBatch
);

jobGalleryRouter.get(
  '/jobs/:jobId/photos',
  requireRole(UserRole.PHOTOGRAPHER, UserRole.ADMIN),
  validate({ params: jobIdParamSchema }),
  jgController.listJobPhotos
);

// Editing, stage progression & version history (assigned PHOTOGRAPHER or ADMIN)
jobGalleryRouter.post(
  '/photos/:photoId/versions',
  requireRole(UserRole.PHOTOGRAPHER, UserRole.ADMIN),
  mediaUploadRateLimiter,
  validate({ params: photoIdParamSchema }),
  photoUploadMiddleware.single('photo'),
  validate({ body: uploadEditedVersionBodySchema }),
  jgController.uploadEditedPhotoVersion
);

jobGalleryRouter.get(
  '/photos/:photoId/versions',
  requireRole(UserRole.PHOTOGRAPHER, UserRole.ADMIN),
  validate({ params: photoIdParamSchema }),
  jgController.listPhotoVersions
);

jobGalleryRouter.get(
  '/photos/:photoId/versions/:versionId/download',
  requireRole(UserRole.PHOTOGRAPHER, UserRole.ADMIN),
  validate({ params: photoVersionParamSchema }),
  jgController.downloadPhotoVersion
);

jobGalleryRouter.patch(
  '/photos/:photoId/stage',
  requireRole(UserRole.PHOTOGRAPHER, UserRole.ADMIN),
  validate({ params: photoIdParamSchema, body: updatePhotoStageSchema }),
  jgController.updatePhotoStage
);

// Revision handling (assigned PHOTOGRAPHER or ADMIN)
jobGalleryRouter.patch(
  '/revisions/:id',
  requireRole(UserRole.PHOTOGRAPHER, UserRole.ADMIN),
  validate({ params: idParamSchema, body: updateRevisionStatusSchema }),
  jgController.updateRevisionStatus
);

// Customer gallery, selection, revision & protected photo preview/download/ZIP
jobGalleryRouter.get(
  '/galleries',
  requireRole(UserRole.CUSTOMER),
  jgController.listMyGalleries
);

jobGalleryRouter.get(
  '/galleries/:id',
  requireRole(UserRole.CUSTOMER),
  validate({ params: idParamSchema }),
  jgController.getMyGallery
);

jobGalleryRouter.post(
  '/galleries/:id/selections/submit',
  requireRole(UserRole.CUSTOMER),
  validate({ params: idParamSchema }),
  jgController.submitSelections
);

jobGalleryRouter.get(
  '/galleries/:id/download-zip',
  requireRole(UserRole.CUSTOMER, UserRole.ADMIN),
  validate({ params: idParamSchema }),
  jgController.downloadGalleryZip
);

jobGalleryRouter.post(
  '/photos/:photoId/selections',
  requireRole(UserRole.CUSTOMER),
  validate({ params: photoIdParamSchema, body: photoSelectionSchema }),
  jgController.selectPhoto
);

jobGalleryRouter.delete(
  '/photos/:photoId/selections/:selectionType',
  requireRole(UserRole.CUSTOMER),
  validate({ params: selectionDeleteParamsSchema }),
  jgController.removePhotoSelection
);

jobGalleryRouter.post(
  '/photos/:photoId/revisions',
  requireRole(UserRole.CUSTOMER),
  validate({ params: photoIdParamSchema, body: createRevisionRequestSchema }),
  jgController.createRevision
);

jobGalleryRouter.get(
  '/photos/:photoId/preview',
  requireRole(UserRole.CUSTOMER, UserRole.PHOTOGRAPHER, UserRole.ADMIN),
  validate({ params: photoIdParamSchema }),
  jgController.previewPhoto
);

jobGalleryRouter.get(
  '/photos/:photoId/download',
  requireRole(UserRole.CUSTOMER, UserRole.PHOTOGRAPHER, UserRole.ADMIN),
  validate({ params: photoIdParamSchema }),
  jgController.downloadPhoto
);

export const adminJobGalleryRouter = Router();

adminJobGalleryRouter.use(
  authenticate,
  requirePasswordChanged,
  requireRole(UserRole.ADMIN)
);

adminJobGalleryRouter.post(
  '/bookings/:bookingId/job',
  validate({ params: bookingIdParamSchema, body: createJobSchema }),
  jgController.createJobForBooking
);

adminJobGalleryRouter.get('/jobs', jgController.listAdminJobs);

adminJobGalleryRouter.get(
  '/jobs/:id',
  validate({ params: idParamSchema }),
  jgController.getAdminJob
);

adminJobGalleryRouter.post(
  '/jobs/:id/assign',
  validate({ params: idParamSchema, body: assignPhotographerSchema }),
  jgController.assignPhotographer
);

adminJobGalleryRouter.patch(
  '/photos/:photoId/review',
  validate({ params: photoIdParamSchema, body: adminReviewPhotoSchema }),
  jgController.reviewPhotoByAdmin
);

adminJobGalleryRouter.patch(
  '/jobs/:jobId/gallery/publish',
  validate({ params: jobIdParamSchema, body: publishGallerySchema }),
  jgController.publishGallery
);

adminJobGalleryRouter.patch(
  '/jobs/:jobId/gallery/deliver',
  validate({ params: jobIdParamSchema, body: deliverGallerySchema }),
  jgController.deliverGallery
);
