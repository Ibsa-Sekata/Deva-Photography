import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import { sendPrivateFile } from '../utils/upload';
import * as billingService from '../services/billingPayment.service';
import {
  ListAdminPaymentsQuery,
  ListInvoicesQuery,
} from '../validators/billingPayment.validator';

export const createInvoice = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.bookingId as unknown as bigint;
  const invoice = await billingService.createInvoiceForBooking({
    adminUserId: req.user!.userId,
    bookingId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message: 'Invoice created successfully.',
    data: { invoice },
  });
});

export const listMyInvoices = asyncHandler(async (req: Request, res: Response) => {
  const result = await billingService.listCustomerInvoices(
    req.user!.userId,
    req.query as unknown as ListInvoicesQuery
  );
  res.status(200).json({ success: true, data: result });
});

export const getMyInvoice = asyncHandler(async (req: Request, res: Response) => {
  const invoiceId = req.params.id as unknown as bigint;
  const invoice = await billingService.getCustomerInvoiceById(req.user!.userId, invoiceId);
  res.status(200).json({ success: true, data: { invoice } });
});

export const listAdminInvoices = asyncHandler(async (req: Request, res: Response) => {
  const result = await billingService.listAdminInvoices(
    req.query as unknown as ListInvoicesQuery
  );
  res.status(200).json({ success: true, data: result });
});

export const getAdminInvoice = asyncHandler(async (req: Request, res: Response) => {
  const invoiceId = req.params.id as unknown as bigint;
  const invoice = await billingService.getAdminInvoiceById(invoiceId);
  res.status(200).json({ success: true, data: { invoice } });
});

export const submitPaymentClaim = asyncHandler(async (req: Request, res: Response) => {
  const invoiceId = req.params.invoiceId as unknown as bigint;
  const result = await billingService.submitPaymentClaim({
    userId: req.user!.userId,
    invoiceId,
    data: req.body,
    file: req.file,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message: req.file
      ? 'Payment transfer details and receipt submitted for Admin verification.'
      : 'Payment claim created. Please upload your bank transfer receipt.',
    data: result,
  });
});

export const uploadPaymentReceipt = asyncHandler(async (req: Request, res: Response) => {
  const paymentId = req.params.id as unknown as bigint;
  const result = await billingService.uploadPaymentReceipt({
    userId: req.user!.userId,
    paymentId,
    file: req.file,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Receipt uploaded and queued for Admin verification.',
    data: result,
  });
});

export const listAdminPayments = asyncHandler(async (req: Request, res: Response) => {
  const result = await billingService.listAdminPayments(
    req.query as unknown as ListAdminPaymentsQuery
  );
  res.status(200).json({ success: true, data: result });
});

export const listMyPayments = asyncHandler(async (req: Request, res: Response) => {
  const result = await billingService.listCustomerPayments(
    req.user!.userId,
    req.query as unknown as ListAdminPaymentsQuery
  );
  res.status(200).json({ success: true, data: result });
});

export const verifyPayment = asyncHandler(async (req: Request, res: Response) => {
  const paymentId = req.params.id as unknown as bigint;
  const result = await billingService.verifyPaymentByAdmin({
    adminUserId: req.user!.userId,
    paymentId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: `Payment ${result.payment.status.toLowerCase()}.`,
    data: result,
  });
});

export const downloadReceipt = asyncHandler(async (req: Request, res: Response) => {
  const { paymentId, receiptId } = req.params as unknown as {
    paymentId: bigint;
    receiptId: bigint;
  };
  const fileInfo = await billingService.getAuthorizedReceiptForDownload({
    userId: req.user!.userId,
    role: req.user!.role,
    paymentId,
    receiptId,
  });

  await sendPrivateFile(res, { ...fileInfo, download: true });
});

export const getInvoiceDeleteSummary = asyncHandler(async (req: Request, res: Response) => {
  const invoiceId = req.params.id as unknown as bigint;
  const summary = await billingService.getInvoiceDeleteSummary(invoiceId);
  res.status(200).json({ success: true, data: summary });
});

export const deleteInvoice = asyncHandler(async (req: Request, res: Response) => {
  const invoiceId = req.params.id as unknown as bigint;
  const result = await billingService.deleteInvoiceByAdmin({
    adminUserId: req.user!.userId,
    invoiceId,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: `Invoice ${result.invoiceNumber} deleted permanently.`,
    data: result,
  });
});

export const voidInvoice = asyncHandler(async (req: Request, res: Response) => {
  const invoiceId = req.params.id as unknown as bigint;
  const invoice = await billingService.voidInvoiceByAdmin({
    adminUserId: req.user!.userId,
    invoiceId,
    data: req.body,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: `Invoice ${invoice.invoiceNumber} voided.`,
    data: { invoice },
  });
});

export const getPaymentDeleteSummary = asyncHandler(async (req: Request, res: Response) => {
  const paymentId = req.params.id as unknown as bigint;
  const summary = await billingService.getPaymentDeleteSummary(paymentId);
  res.status(200).json({ success: true, data: summary });
});

export const deletePayment = asyncHandler(async (req: Request, res: Response) => {
  const paymentId = req.params.id as unknown as bigint;
  const result = await billingService.deleteUnverifiedPaymentByAdmin({
    adminUserId: req.user!.userId,
    paymentId,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: `Payment record (${result.transactionReference}) deleted permanently.`,
    data: result,
  });
});

export const reversePayment = asyncHandler(async (req: Request, res: Response) => {
  const paymentId = req.params.id as unknown as bigint;
  const result = await billingService.reverseApprovedPaymentByAdmin({
    adminUserId: req.user!.userId,
    paymentId,
    data: req.body,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: `Verified payment reversed and invoice ${result.invoice.invoiceNumber} recalculated.`,
    data: result,
  });
});
