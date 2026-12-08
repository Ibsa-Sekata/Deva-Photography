import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import * as studioService from '../services/studio.service';

export const getStudioSettings = asyncHandler(async (_req: Request, res: Response) => {
  const settings = await studioService.getStudioSettings();
  res.status(200).json({ success: true, data: { settings } });
});

export const updateStudioSettings = asyncHandler(async (req: Request, res: Response) => {
  const settings = await studioService.updateStudioSettings({
    adminUserId: req.user!.userId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Studio settings updated successfully.',
    data: { settings },
  });
});

export const listCustomerBankAccounts = asyncHandler(
  async (_req: Request, res: Response) => {
    const bankAccounts = await studioService.listActiveBankAccountsForTransfer();
    res.status(200).json({ success: true, data: { bankAccounts } });
  }
);

export const listAdminBankAccounts = asyncHandler(async (_req: Request, res: Response) => {
  const bankAccounts = await studioService.listAdminBankAccounts();
  res.status(200).json({ success: true, data: { bankAccounts } });
});

export const createBankAccount = asyncHandler(async (req: Request, res: Response) => {
  const bankAccount = await studioService.createBankAccount({
    adminUserId: req.user!.userId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message: 'Studio bank account created successfully.',
    data: { bankAccount },
  });
});

export const updateBankAccount = asyncHandler(async (req: Request, res: Response) => {
  const accountId = req.params.id as unknown as bigint;
  const bankAccount = await studioService.updateBankAccount({
    adminUserId: req.user!.userId,
    accountId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Studio bank account updated successfully.',
    data: { bankAccount },
  });
});

export const deactivateBankAccount = asyncHandler(async (req: Request, res: Response) => {
  const accountId = req.params.id as unknown as bigint;
  const bankAccount = await studioService.setBankAccountActiveStatus({
    adminUserId: req.user!.userId,
    accountId,
    isActive: false,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Studio bank account deactivated successfully.',
    data: { bankAccount },
  });
});

export const reactivateBankAccount = asyncHandler(async (req: Request, res: Response) => {
  const accountId = req.params.id as unknown as bigint;
  const bankAccount = await studioService.setBankAccountActiveStatus({
    adminUserId: req.user!.userId,
    accountId,
    isActive: true,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Studio bank account reactivated successfully.',
    data: { bankAccount },
  });
});

export const listBlockedDates = asyncHandler(async (_req: Request, res: Response) => {
  const blockedDates = await studioService.listBlockedDates();
  res.status(200).json({ success: true, data: { blockedDates } });
});

export const addBlockedDate = asyncHandler(async (req: Request, res: Response) => {
  const blockedDate = await studioService.addBlockedDate({
    adminUserId: req.user!.userId,
    data: req.body,
    ipAddress: req.ip,
  });
  res.status(201).json({
    success: true,
    message: 'Unavailable studio date added.',
    data: { blockedDate },
  });
});

export const removeBlockedDate = asyncHandler(async (req: Request, res: Response) => {
  const blockedDateId = req.params.id as unknown as bigint;
  await studioService.removeBlockedDate({
    adminUserId: req.user!.userId,
    blockedDateId,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: 'Blocked date removed.',
  });
});

export const getPublicAvailability = asyncHandler(async (req: Request, res: Response) => {
  const fromDate = typeof req.query.fromDate === 'string' ? req.query.fromDate : undefined;
  const toDate = typeof req.query.toDate === 'string' ? req.query.toDate : undefined;
  const availability = await studioService.getPublicAvailability({ fromDate, toDate });
  res.status(200).json({ success: true, data: availability });
});

export const deleteBankAccount = asyncHandler(async (req: Request, res: Response) => {
  const accountId = req.params.id as unknown as bigint;
  const result = await studioService.deleteBankAccountByAdmin({
    adminUserId: req.user!.userId,
    accountId,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: `Bank account (${result.bankName}) deleted permanently.`,
    data: result,
  });
});
