import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import * as adminUserService from '../services/adminUser.service';
import { ListUsersQuery } from '../validators/adminUser.validator';

export const listUsers = asyncHandler(async (req: Request, res: Response) => {
  const result = await adminUserService.listUsers(
    req.query as unknown as ListUsersQuery
  );

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const getUserById = asyncHandler(async (req: Request, res: Response) => {
  const targetUserId = req.params.id as unknown as bigint;
  const user = await adminUserService.getUserById(targetUserId);

  res.status(200).json({
    success: true,
    data: { user },
  });
});

export const createUser = asyncHandler(async (req: Request, res: Response) => {
  const user = await adminUserService.createUserByAdmin({
    adminUserId: req.user!.userId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message: 'User account created successfully.',
    data: { user },
  });
});

export const updateUser = asyncHandler(async (req: Request, res: Response) => {
  const targetUserId = req.params.id as unknown as bigint;
  const user = await adminUserService.updateUserByAdmin({
    adminUserId: req.user!.userId,
    targetUserId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'User account updated successfully.',
    data: { user },
  });
});

export const deactivateUser = asyncHandler(async (req: Request, res: Response) => {
  const targetUserId = req.params.id as unknown as bigint;
  const user = await adminUserService.setUserActiveStatusByAdmin({
    adminUserId: req.user!.userId,
    targetUserId,
    isActive: false,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'User account deactivated successfully.',
    data: { user },
  });
});

export const reactivateUser = asyncHandler(async (req: Request, res: Response) => {
  const targetUserId = req.params.id as unknown as bigint;
  const user = await adminUserService.setUserActiveStatusByAdmin({
    adminUserId: req.user!.userId,
    targetUserId,
    isActive: true,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'User account reactivated successfully.',
    data: { user },
  });
});

export const getUserDeleteSummary = asyncHandler(async (req: Request, res: Response) => {
  const targetUserId = req.params.id as unknown as bigint;
  const summary = await adminUserService.getUserDeleteSummary(targetUserId);

  res.status(200).json({
    success: true,
    data: summary,
  });
});

export const deleteUser = asyncHandler(async (req: Request, res: Response) => {
  const targetUserId = req.params.id as unknown as bigint;
  const result = await adminUserService.deleteUserByAdmin({
    adminUserId: req.user!.userId,
    targetUserId,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: `User account ${result.fullName} deleted permanently.`,
    data: result,
  });
});
