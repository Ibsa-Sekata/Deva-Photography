import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import * as publicLandingService from '../services/publicLanding.service';

export const getPublicLanding = asyncHandler(async (_req: Request, res: Response) => {
  const data = await publicLandingService.getPublicLandingData();
  res.status(200).json({
    success: true,
    data,
  });
});
