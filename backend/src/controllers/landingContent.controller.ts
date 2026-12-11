import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { sendPublicLandingMediaFile } from '../utils/upload';
import * as landingContentService from '../services/landingContent.service';

export const servePublicLandingMedia = asyncHandler(async (req: Request, res: Response) => {
  const { folder, filename } = req.params as { folder: string; filename: string };
  await sendPublicLandingMediaFile(res, { folder, filename });
});

export const listAdminPortfolio = asyncHandler(async (_req: Request, res: Response) => {
  const items = await landingContentService.listAdminPortfolioItems();
  res.status(200).json({ success: true, data: { items } });
});

export const createPortfolioItem = asyncHandler(async (req: Request, res: Response) => {
  const item = await landingContentService.createPortfolioItemByAdmin({
    adminUserId: req.user!.userId,
    data: req.body,
    file: req.file,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message: 'Portfolio image added to landing page.',
    data: { item },
  });
});

export const updatePortfolioItem = asyncHandler(async (req: Request, res: Response) => {
  const itemId = req.params.id as unknown as bigint;
  const item = await landingContentService.updatePortfolioItemByAdmin({
    adminUserId: req.user!.userId,
    itemId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Portfolio item updated.',
    data: { item },
  });
});

export const replacePortfolioItemImage = asyncHandler(async (req: Request, res: Response) => {
  const itemId = req.params.id as unknown as bigint;
  const item = await landingContentService.replacePortfolioItemImageByAdmin({
    adminUserId: req.user!.userId,
    itemId,
    file: req.file,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Portfolio image replaced successfully.',
    data: { item },
  });
});

export const reorderPortfolioItems = asyncHandler(async (req: Request, res: Response) => {
  const items = await landingContentService.reorderPortfolioItemsByAdmin({
    adminUserId: req.user!.userId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Portfolio display order updated.',
    data: { items },
  });
});

export const deletePortfolioItem = asyncHandler(async (req: Request, res: Response) => {
  const itemId = req.params.id as unknown as bigint;
  const result = await landingContentService.deletePortfolioItemByAdmin({
    adminUserId: req.user!.userId,
    itemId,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Portfolio image deleted.',
    data: result,
  });
});

export const uploadServiceImage = asyncHandler(async (req: Request, res: Response) => {
  const serviceId = req.params.id as unknown as bigint;
  const service = await landingContentService.setServiceImageByAdmin({
    adminUserId: req.user!.userId,
    serviceId,
    file: req.file,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Service image updated successfully.',
    data: { service },
  });
});

export const removeServiceImage = asyncHandler(async (req: Request, res: Response) => {
  const serviceId = req.params.id as unknown as bigint;
  const service = await landingContentService.removeServiceImageByAdmin({
    adminUserId: req.user!.userId,
    serviceId,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Custom service image removed.',
    data: { service },
  });
});
