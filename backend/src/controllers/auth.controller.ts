import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import * as authService from '../services/auth.service';

export const register = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.registerCustomer({
    ...req.body,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message: 'Customer account registered successfully.',
    data: result,
  });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.loginUser({
    phone: req.body.phone,
    email: req.body.email,
    identifier: req.body.identifier,
    password: req.body.password,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: result.mustChangePassword
      ? 'Login successful. Password change is required before accessing protected endpoints.'
      : 'Login successful.',
    data: result,
  });
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user!;
  await authService.logoutUser({
    userId: user.userId,
    jti: user.tokenJti,
    expiresAt: user.tokenExpiresAt,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
  });
});

export const me = asyncHandler(async (req: Request, res: Response) => {
  const user = await authService.getAuthenticatedUser(req.user!.userId);

  res.status(200).json({
    success: true,
    data: { user },
  });
});

export const changePassword = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.changePassword({
    userId: req.user!.userId,
    currentPassword: req.body.currentPassword,
    newPassword: req.body.newPassword,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Password updated successfully. Previous sessions have been invalidated.',
    data: result,
  });
});

export const forgotPassword = asyncHandler(async (req: Request, res: Response) => {
  await authService.requestPasswordReset({
    email: req.body.email,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message:
      'If an active account exists for that email, password reset instructions have been sent.',
  });
});

export const resetPassword = asyncHandler(async (req: Request, res: Response) => {
  await authService.resetPassword({
    token: req.body.token,
    newPassword: req.body.newPassword,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Password has been reset successfully. Please sign in with your new password.',
  });
});
