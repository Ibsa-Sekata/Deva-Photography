import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import * as bookingService from '../services/booking.service';
import { ListBookingsQuery } from '../validators/booking.validator';

export const createBooking = asyncHandler(async (req: Request, res: Response) => {
  const booking = await bookingService.createCustomerBooking({
    userId: req.user!.userId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message: 'Booking created successfully.',
    data: { booking },
  });
});

export const listMyBookings = asyncHandler(async (req: Request, res: Response) => {
  const result = await bookingService.listCustomerBookings(
    req.user!.userId,
    req.query as unknown as ListBookingsQuery
  );

  res.status(200).json({ success: true, data: result });
});

export const getMyBooking = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.id as unknown as bigint;
  const booking = await bookingService.getCustomerBookingById(req.user!.userId, bookingId);
  res.status(200).json({ success: true, data: { booking } });
});

export const submitMyBooking = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.id as unknown as bigint;
  const booking = await bookingService.submitCustomerBooking({
    userId: req.user!.userId,
    bookingId,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: 'Booking submitted for Admin approval.',
    data: { booking },
  });
});

export const cancelMyBooking = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.id as unknown as bigint;
  const booking = await bookingService.cancelCustomerBooking({
    userId: req.user!.userId,
    bookingId,
    reason: req.body.reason,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: 'Booking cancelled successfully.',
    data: { booking },
  });
});

export const listAdminBookings = asyncHandler(async (req: Request, res: Response) => {
  const result = await bookingService.listAdminBookings(
    req.query as unknown as ListBookingsQuery
  );
  res.status(200).json({ success: true, data: result });
});

export const getAdminBooking = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.id as unknown as bigint;
  const booking = await bookingService.getAdminBookingById(bookingId);
  res.status(200).json({ success: true, data: { booking } });
});

export const decideBooking = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.id as unknown as bigint;
  const booking = await bookingService.decideBookingByAdmin({
    adminUserId: req.user!.userId,
    bookingId,
    data: req.body,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: 'Booking decision recorded.',
    data: { booking },
  });
});

export const confirmBooking = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.id as unknown as bigint;
  const booking = await bookingService.confirmBookingByAdmin({
    adminUserId: req.user!.userId,
    bookingId,
    data: req.body,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: 'Booking confirmed successfully.',
    data: { booking },
  });
});

export const updateBookingStatus = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.id as unknown as bigint;
  const booking = await bookingService.updateBookingStatusByAdmin({
    adminUserId: req.user!.userId,
    bookingId,
    data: req.body,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: 'Booking status updated successfully.',
    data: { booking },
  });
});
