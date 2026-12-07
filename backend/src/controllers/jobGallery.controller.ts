import { Request, Response } from 'express';
import { SelectionType } from '@prisma/client';
import { asyncHandler } from '../utils/asyncHandler';
import { sendPrivateFile } from '../utils/upload';
import * as jgService from '../services/jobGallery.service';

export const createJobForBooking = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.bookingId as unknown as bigint;
  const job = await jgService.createJobForBooking({
    adminUserId: req.user!.userId,
    bookingId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message: 'Photography job created successfully.',
    data: { job },
  });
});

export const assignPhotographer = asyncHandler(async (req: Request, res: Response) => {
  const jobId = req.params.id as unknown as bigint;
  const assignment = await jgService.assignPhotographerToJob({
    adminUserId: req.user!.userId,
    jobId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Photographer assigned successfully.',
    data: { assignment },
  });
});

export const listAdminJobs = asyncHandler(async (_req: Request, res: Response) => {
  const jobs = await jgService.listAdminJobs();
  res.status(200).json({ success: true, data: { jobs } });
});

export const getAdminJob = asyncHandler(async (req: Request, res: Response) => {
  const jobId = req.params.id as unknown as bigint;
  const job = await jgService.getAdminJobById(jobId);
  res.status(200).json({ success: true, data: { job } });
});

export const listPhotographerJobs = asyncHandler(async (req: Request, res: Response) => {
  const jobs = await jgService.listPhotographerJobs(req.user!.userId);
  res.status(200).json({ success: true, data: { jobs } });
});

export const getPhotographerJob = asyncHandler(async (req: Request, res: Response) => {
  const jobId = req.params.id as unknown as bigint;
  const job = await jgService.getPhotographerJobById(req.user!.userId, jobId);
  res.status(200).json({ success: true, data: { job } });
});

export const updateJobProgress = asyncHandler(async (req: Request, res: Response) => {
  const jobId = req.params.id as unknown as bigint;
  const job = await jgService.updateJobProgressByPhotographer({
    userId: req.user!.userId,
    jobId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Job progress updated successfully.',
    data: { job },
  });
});

export const uploadJobPhoto = asyncHandler(async (req: Request, res: Response) => {
  const jobId = req.params.jobId as unknown as bigint;
  const asset = await jgService.uploadJobPhoto({
    userId: req.user!.userId,
    role: req.user!.role,
    jobId,
    data: req.body,
    file: req.file,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message: 'Photo uploaded to private storage.',
    data: { asset },
  });
});

export const uploadJobPhotosBatch = asyncHandler(async (req: Request, res: Response) => {
  const jobId = req.params.jobId as unknown as bigint;
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  const result = await jgService.uploadJobPhotosBatch({
    userId: req.user!.userId,
    role: req.user!.role,
    jobId,
    data: req.body,
    files,
    ipAddress: req.ip,
  });

  res.status(result.uploadedCount > 0 ? 201 : 400).json({
    success: result.uploadedCount > 0,
    message:
      result.uploadedCount > 0
        ? `${result.uploadedCount} photograph(s) uploaded${result.failedCount > 0 ? `, ${result.failedCount} failed` : ''}.`
        : 'All files in this upload batch failed validation.',
    data: result,
  });
});

export const uploadEditedPhotoVersion = asyncHandler(async (req: Request, res: Response) => {
  const photoId = req.params.photoId as unknown as bigint;
  const asset = await jgService.uploadEditedPhotoVersion({
    userId: req.user!.userId,
    role: req.user!.role,
    photoId,
    data: req.body,
    file: req.file,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message: 'Edited photograph version saved.',
    data: { asset },
  });
});

export const updatePhotoStage = asyncHandler(async (req: Request, res: Response) => {
  const photoId = req.params.photoId as unknown as bigint;
  const asset = await jgService.updatePhotoStage({
    userId: req.user!.userId,
    role: req.user!.role,
    photoId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Photograph stage updated.',
    data: { asset },
  });
});

export const listPhotoVersions = asyncHandler(async (req: Request, res: Response) => {
  const photoId = req.params.photoId as unknown as bigint;
  const versions = await jgService.listPhotoVersions({
    userId: req.user!.userId,
    role: req.user!.role,
    photoId,
  });
  res.status(200).json({ success: true, data: { versions } });
});

export const downloadPhotoVersion = asyncHandler(async (req: Request, res: Response) => {
  const { photoId, versionId } = req.params as unknown as {
    photoId: bigint;
    versionId: bigint;
  };
  const fileInfo = await jgService.getAuthorizedVersionForDownload({
    userId: req.user!.userId,
    role: req.user!.role,
    photoId,
    versionId,
  });

  await sendPrivateFile(res, { ...fileInfo, download: req.query.inline !== '1' });
});

export const reviewPhotoByAdmin = asyncHandler(async (req: Request, res: Response) => {
  const photoId = req.params.photoId as unknown as bigint;
  const asset = await jgService.reviewPhotoByAdmin({
    adminUserId: req.user!.userId,
    photoId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message:
      req.body.decision === 'APPROVE'
        ? 'Photograph approved.'
        : 'Correction requested and photographer notified.',
    data: { asset },
  });
});

export const listJobPhotos = asyncHandler(async (req: Request, res: Response) => {
  const jobId = req.params.jobId as unknown as bigint;
  const assets = await jgService.listJobPhotos({
    userId: req.user!.userId,
    role: req.user!.role,
    jobId,
  });
  res.status(200).json({ success: true, data: { assets } });
});

export const publishGallery = asyncHandler(async (req: Request, res: Response) => {
  const jobId = req.params.jobId as unknown as bigint;
  const gallery = await jgService.publishJobGalleryByAdmin({
    adminUserId: req.user!.userId,
    jobId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: `Gallery ${req.body.mode === 'PREVIEW' ? 'previews' : 'final photos'} published.`,
    data: { gallery },
  });
});

export const deliverGallery = asyncHandler(async (req: Request, res: Response) => {
  const jobId = req.params.jobId as unknown as bigint;
  const gallery = await jgService.deliverGalleryByAdmin({
    adminUserId: req.user!.userId,
    jobId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Final gallery marked as delivered to customer.',
    data: { gallery },
  });
});

export const listMyGalleries = asyncHandler(async (req: Request, res: Response) => {
  const galleries = await jgService.listCustomerGalleries(req.user!.userId);
  res.status(200).json({ success: true, data: { galleries } });
});

export const getMyGallery = asyncHandler(async (req: Request, res: Response) => {
  const galleryId = req.params.id as unknown as bigint;
  const gallery = await jgService.getCustomerGalleryById(req.user!.userId, galleryId);
  res.status(200).json({ success: true, data: { gallery } });
});

export const selectPhoto = asyncHandler(async (req: Request, res: Response) => {
  const photoAssetId = req.params.photoId as unknown as bigint;
  const selection = await jgService.addPhotoSelection({
    userId: req.user!.userId,
    photoAssetId,
    selectionType: req.body.selectionType,
  });

  res.status(201).json({
    success: true,
    message: 'Photo selection saved.',
    data: { selection },
  });
});

export const removePhotoSelection = asyncHandler(async (req: Request, res: Response) => {
  const { photoId, selectionType } = req.params as unknown as {
    photoId: bigint;
    selectionType: SelectionType;
  };
  await jgService.removePhotoSelection({
    userId: req.user!.userId,
    photoAssetId: photoId,
    selectionType,
  });
  res.status(200).json({ success: true, message: 'Photo selection removed.' });
});

export const submitSelections = asyncHandler(async (req: Request, res: Response) => {
  const galleryId = req.params.id as unknown as bigint;
  const summary = await jgService.submitCustomerSelections({
    userId: req.user!.userId,
    galleryId,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Your selections have been sent to the photographer and studio team.',
    data: summary,
  });
});

export const createRevision = asyncHandler(async (req: Request, res: Response) => {
  const photoAssetId = req.params.photoId as unknown as bigint;
  const revision = await jgService.createRevisionRequest({
    userId: req.user!.userId,
    photoAssetId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message: 'Revision request submitted.',
    data: { revision },
  });
});

export const updateRevisionStatus = asyncHandler(async (req: Request, res: Response) => {
  const revisionId = req.params.id as unknown as bigint;
  const revision = await jgService.updateRevisionStatus({
    userId: req.user!.userId,
    role: req.user!.role,
    revisionId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Revision request updated.',
    data: { revision },
  });
});

export const previewPhoto = asyncHandler(async (req: Request, res: Response) => {
  const photoId = req.params.photoId as unknown as bigint;
  const fileInfo = await jgService.getAuthorizedPhotoForDownload({
    userId: req.user!.userId,
    role: req.user!.role,
    photoId,
    mode: 'preview',
    ipAddress: req.ip,
  });

  await sendPrivateFile(res, { ...fileInfo, download: false });
});

export const downloadPhoto = asyncHandler(async (req: Request, res: Response) => {
  const photoId = req.params.photoId as unknown as bigint;
  const fileInfo = await jgService.getAuthorizedPhotoForDownload({
    userId: req.user!.userId,
    role: req.user!.role,
    photoId,
    mode: 'download',
    ipAddress: req.ip,
  });

  await sendPrivateFile(res, { ...fileInfo, download: true });
});

export const downloadGalleryZip = asyncHandler(async (req: Request, res: Response) => {
  const galleryId = req.params.id as unknown as bigint;
  const zipRes = await jgService.getAuthorizedGalleryZipDownload({
    userId: req.user!.userId,
    role: req.user!.role,
    galleryId,
    ipAddress: req.ip,
  });

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${zipRes.filename}"`);
  res.setHeader('Content-Length', String(zipRes.buffer.length));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(zipRes.buffer);
});
