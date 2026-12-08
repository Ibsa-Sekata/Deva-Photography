import { Request, Response } from 'express';
import * as feedbackService from '../services/feedback.service';
import { asyncHandler } from '../utils/asyncHandler';
import { ListAdminFeedbackQuery } from '../validators/feedback.validator';

export const listMyFeedback = asyncHandler(async (req: Request, res: Response) => {
  const data = await feedbackService.listMyCompletedBookingsWithFeedback(req.user!.userId);
  res.status(200).json({ success: true, data });
});

export const createFeedback = asyncHandler(async (req: Request, res: Response) => {
  const feedback = await feedbackService.createCustomerFeedback({
    userId: req.user!.userId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message: 'Thank you! Your feedback has been submitted.',
    data: { feedback },
  });
});

export const updateMyFeedback = asyncHandler(async (req: Request, res: Response) => {
  const feedbackId = req.params.id as unknown as bigint;
  const feedback = await feedbackService.updateCustomerFeedback({
    userId: req.user!.userId,
    feedbackId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Your feedback has been updated.',
    data: { feedback },
  });
});

export const listAdminFeedback = asyncHandler(async (req: Request, res: Response) => {
  const result = await feedbackService.listAdminFeedback(
    req.query as unknown as ListAdminFeedbackQuery
  );
  res.status(200).json({ success: true, data: result });
});

export const reviewAdminFeedback = asyncHandler(async (req: Request, res: Response) => {
  const feedbackId = req.params.id as unknown as bigint;
  const feedback = await feedbackService.reviewAdminFeedback({
    adminUserId: req.user!.userId,
    feedbackId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Feedback review saved.',
    data: { feedback },
  });
});

export const moderateAdminFeedback = asyncHandler(async (req: Request, res: Response) => {
  const feedbackId = req.params.id as unknown as bigint;
  const feedback = await feedbackService.moderateAdminFeedback({
    adminUserId: req.user!.userId,
    feedbackId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: feedback.isHidden
      ? 'Feedback moderated and hidden from public aggregates.'
      : 'Feedback restored to visible status.',
    data: { feedback },
  });
});

export const deleteAdminFeedback = asyncHandler(async (req: Request, res: Response) => {
  const feedbackId = req.params.id as unknown as bigint;
  const result = await feedbackService.deleteFeedbackByAdmin({
    adminUserId: req.user!.userId,
    feedbackId,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: `Feedback for ${result.bookingNumber} deleted permanently.`,
    data: result,
  });
});
