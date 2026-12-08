import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import * as statementService from '../services/statementDocument.service';

export const issueStatement = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.bookingId as unknown as bigint;
  const statement = await statementService.issueBookingStatementByAdmin({
    adminUserId: req.user!.userId,
    bookingId,
    data: req.body,
    ipAddress: req.ip,
  });
  res.status(201).json({
    success: true,
    message: 'Booking statement issued.',
    data: { statement },
  });
});

export const listAdminStatements = asyncHandler(async (_req: Request, res: Response) => {
  const statements = await statementService.listAdminStatements();
  res.status(200).json({ success: true, data: { statements } });
});

export const listMyStatements = asyncHandler(async (req: Request, res: Response) => {
  const statements = await statementService.listCustomerStatements(req.user!.userId);
  res.status(200).json({ success: true, data: { statements } });
});

export const downloadStatementPdf = asyncHandler(async (req: Request, res: Response) => {
  const statementId = req.params.id as unknown as bigint;
  const pdf = await statementService.getAuthorizedStatementPdf({
    userId: req.user!.userId,
    role: req.user!.role,
    statementId,
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${pdf.filename}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(pdf.buffer);
});

export const downloadQuotationPdf = asyncHandler(async (req: Request, res: Response) => {
  const quotationId = req.params.id as unknown as bigint;
  const pdf = await statementService.getAuthorizedQuotationPdf({
    userId: req.user!.userId,
    role: req.user!.role,
    quotationId,
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${pdf.filename}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(pdf.buffer);
});

export const downloadInvoicePdf = asyncHandler(async (req: Request, res: Response) => {
  const invoiceId = req.params.id as unknown as bigint;
  const pdf = await statementService.getAuthorizedInvoicePdf({
    userId: req.user!.userId,
    role: req.user!.role,
    invoiceId,
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${pdf.filename}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(pdf.buffer);
});

export const supersedeStatement = asyncHandler(async (req: Request, res: Response) => {
  const statementId = req.params.id as unknown as bigint;
  const statement = await statementService.supersedeStatementByAdmin({
    adminUserId: req.user!.userId,
    statementId,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: `Statement ${statement.statementNumber} archived (superseded).`,
    data: { statement },
  });
});

export const deleteStatement = asyncHandler(async (req: Request, res: Response) => {
  const statementId = req.params.id as unknown as bigint;
  const result = await statementService.deleteStatementByAdmin({
    adminUserId: req.user!.userId,
    statementId,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: `Booking statement ${result.statementNumber} deleted permanently.`,
    data: result,
  });
});
