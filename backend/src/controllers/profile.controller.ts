import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import * as profileService from '../services/profile.service';

export const getMe = asyncHandler(async (req: Request, res: Response) => {
  const user = await profileService.getMyProfile(req.user!.userId);

  res.status(200).json({
    success: true,
    data: { user },
  });
});

export const updateMe = asyncHandler(async (req: Request, res: Response) => {
  const user = await profileService.updateMyProfile({
    userId: req.user!.userId,
    role: req.user!.role,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully.',
    data: { user },
  });
});
