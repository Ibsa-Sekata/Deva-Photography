import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import * as deliveryService from '../services/externalDelivery.service';
import { ListDeliveriesQuery } from '../validators/statementDelivery.validator';

export const listAdminDeliveries = asyncHandler(async (req: Request, res: Response) => {
  const result = await deliveryService.listAdminDeliveries(
    req.query as unknown as ListDeliveriesQuery
  );
  res.status(200).json({ success: true, data: result });
});

export const upsertExternalDelivery = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.bookingId as unknown as bigint;
  const delivery = await deliveryService.upsertExternalDeliveryByAdmin({
    adminUserId: req.user!.userId,
    bookingId,
    data: req.body,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: 'External delivery record saved.',
    data: { delivery },
  });
});

export const markBookingDelivered = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.bookingId as unknown as bigint;
  const delivery = await deliveryService.markBookingDeliveredByAdmin({
    adminUserId: req.user!.userId,
    bookingId,
    data: req.body,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: 'Photographs marked as delivered and customer notified.',
    data: { delivery },
  });
});

export const listMyDeliveries = asyncHandler(async (req: Request, res: Response) => {
  const deliveries = await deliveryService.listCustomerDeliveries(req.user!.userId);
  res.status(200).json({ success: true, data: { deliveries } });
});

export const confirmMyDelivery = asyncHandler(async (req: Request, res: Response) => {
  const deliveryId = req.params.id as unknown as bigint;
  const delivery = await deliveryService.confirmCustomerDelivery({
    userId: req.user!.userId,
    deliveryId,
    data: req.body,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: 'Photograph delivery confirmed. Thank you!',
    data: { delivery },
  });
});

export const reportDeliveryNotReceived = asyncHandler(async (req: Request, res: Response) => {
  const deliveryId = req.params.id as unknown as bigint;
  const delivery = await deliveryService.reportDeliveryNotReceived({
    userId: req.user!.userId,
    deliveryId,
    data: req.body,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: 'Studio Admin has been notified that photographs were not received.',
    data: { delivery },
  });
});

export const deleteExternalDelivery = asyncHandler(async (req: Request, res: Response) => {
  const deliveryId = req.params.id as unknown as bigint;
  const result = await deliveryService.deleteExternalDeliveryByAdmin({
    adminUserId: req.user!.userId,
    deliveryId,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: `External delivery record for ${result.bookingNumber} deleted.`,
    data: result,
  });
});
