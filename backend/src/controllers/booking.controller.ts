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

export const proposeBookingDate = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.id as unknown as bigint;
  const booking = await bookingService.proposeBookingDateByAdmin({
    adminUserId: req.user!.userId,
    bookingId,
    data: req.body,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: 'Alternative appointment date proposed to customer.',
    data: { booking },
  });
});

export const respondProposedDate = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.id as unknown as bigint;
  const booking = await bookingService.respondToProposedDateByCustomer({
    userId: req.user!.userId,
    bookingId,
    data: req.body,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message:
      req.body.decision === 'ACCEPT'
        ? 'Proposed appointment date accepted.'
        : 'Proposed appointment date declined.',
    data: { booking },
  });
});

export const rescheduleBooking = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.id as unknown as bigint;
  const booking = await bookingService.rescheduleBookingByAdmin({
    adminUserId: req.user!.userId,
    bookingId,
    data: req.body,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: 'Booking appointment rescheduled successfully.',
    data: { booking },
  });
});

export const updateInternalNotes = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.id as unknown as bigint;
  const booking = await bookingService.updateBookingInternalNotesByAdmin({
    adminUserId: req.user!.userId,
    bookingId,
    data: req.body,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: 'Internal booking notes updated.',
    data: { booking },
  });
});

export const listAppointmentsCalendar = asyncHandler(async (req: Request, res: Response) => {
  const now = new Date();
  const defaultFrom = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
    .toISOString()
    .slice(0, 10);
  const defaultTo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0))
    .toISOString()
    .slice(0, 10);

  const fromDate =
    typeof req.query.fromDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.fromDate)
      ? req.query.fromDate
      : defaultFrom;
  const toDate =
    typeof req.query.toDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.toDate)
      ? req.query.toDate
      : defaultTo;

  const calendar = await bookingService.listAppointmentsCalendarByAdmin({ fromDate, toDate });
  res.status(200).json({ success: true, data: calendar });
});

export const getBookingDeleteSummary = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.id as unknown as bigint;
  const summary = await bookingService.getBookingDeleteSummary(bookingId);
  res.status(200).json({ success: true, data: summary });
});

export const deleteBooking = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.id as unknown as bigint;
  const result = await bookingService.deleteBookingByAdmin({
    adminUserId: req.user!.userId,
    bookingId,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: `Booking ${result.bookingNumber} deleted permanently.`,
    data: result,
  });
});

export const deleteAppointment = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.id as unknown as bigint;
  const booking = await bookingService.deleteAppointmentByAdmin({
    adminUserId: req.user!.userId,
    bookingId,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Appointment removed from studio calendar and booking cancelled.',
    data: { booking },
  });
});

export const updateBookingAgreedPrice = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.id as unknown as bigint;
  const booking = await bookingService.updateBookingAgreedPriceByAdmin({
    adminUserId: req.user!.userId,
    bookingId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Agreed booking price updated successfully.',
    data: { booking },
  });
});

export const setBookingFinalPrice = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.id as unknown as bigint;
  const booking = await bookingService.setBookingFinalPriceByAdmin({
    adminUserId: req.user!.userId,
    bookingId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Final booking quantity and price confirmed.',
    data: { booking },
  });
});

export const downloadBookingSummaryPdf = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.id as unknown as bigint;
  const pdf = await bookingService.getAuthorizedBookingSummaryPdf({
    userId: req.user!.userId,
    role: req.user!.role,
    bookingId,
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${pdf.filename}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(pdf.buffer);
});
