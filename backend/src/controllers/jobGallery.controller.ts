import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { sendPrivateFile } from '../utils/upload';
import * as jgService from '../services/jobGallery.service';
import { SelectionType } from '@prisma/client';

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

export const downloadPhoto = asyncHandler(async (req: Request, res: Response) => {
  const photoId = req.params.photoId as unknown as bigint;
  const fileInfo = await jgService.getAuthorizedPhotoForDownload({
    userId: req.user!.userId,
    role: req.user!.role,
    photoId,
  });

  await sendPrivateFile(res, { ...fileInfo, download: true });
});
