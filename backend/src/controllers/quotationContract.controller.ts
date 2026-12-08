import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import * as qcService from '../services/quotationContract.service';
import { ListAdminQuotationsQuery } from '../validators/quotationContract.validator';

export const createQuotation = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.bookingId as unknown as bigint;
  const quotation = await qcService.createQuotation({
    adminUserId: req.user!.userId,
    bookingId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message: 'Quotation created successfully.',
    data: { quotation },
  });
});

export const sendQuotation = asyncHandler(async (req: Request, res: Response) => {
  const quotationId = req.params.id as unknown as bigint;
  const quotation = await qcService.sendQuotation({
    adminUserId: req.user!.userId,
    quotationId,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Quotation sent to customer.',
    data: { quotation },
  });
});

export const listAdminQuotations = asyncHandler(async (req: Request, res: Response) => {
  const result = await qcService.listAdminQuotations(
    req.query as unknown as ListAdminQuotationsQuery
  );
  res.status(200).json({ success: true, data: result });
});

export const listBookingQuotations = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.bookingId as unknown as bigint;
  const quotations = await qcService.listBookingQuotations({
    userId: req.user!.userId,
    role: req.user!.role,
    bookingId,
  });

  res.status(200).json({ success: true, data: { quotations } });
});

export const respondToQuotation = asyncHandler(async (req: Request, res: Response) => {
  const quotationId = req.params.id as unknown as bigint;
  const quotation = await qcService.respondToQuotation({
    userId: req.user!.userId,
    quotationId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: `Quotation ${quotation.status.toLowerCase()}.`,
    data: { quotation },
  });
});

export const upsertContract = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.bookingId as unknown as bigint;
  const contract = await qcService.upsertContract({
    adminUserId: req.user!.userId,
    bookingId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message: 'Contract saved successfully.',
    data: { contract },
  });
});

export const sendContract = asyncHandler(async (req: Request, res: Response) => {
  const contractId = req.params.id as unknown as bigint;
  const contract = await qcService.sendContract({
    adminUserId: req.user!.userId,
    contractId,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: 'Contract sent to customer.',
    data: { contract },
  });
});

export const getBookingContract = asyncHandler(async (req: Request, res: Response) => {
  const bookingId = req.params.bookingId as unknown as bigint;
  const contract = await qcService.getBookingContract({
    userId: req.user!.userId,
    role: req.user!.role,
    bookingId,
  });

  res.status(200).json({ success: true, data: { contract } });
});

export const respondToContract = asyncHandler(async (req: Request, res: Response) => {
  const contractId = req.params.id as unknown as bigint;
  const contract = await qcService.respondToContract({
    userId: req.user!.userId,
    contractId,
    data: req.body,
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: `Contract ${contract.status.toLowerCase()}.`,
    data: { contract },
  });
});

export const deleteQuotation = asyncHandler(async (req: Request, res: Response) => {
  const quotationId = req.params.id as unknown as bigint;
  const result = await qcService.deleteQuotationByAdmin({
    adminUserId: req.user!.userId,
    quotationId,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: `Quotation ${result.quotationNumber} deleted permanently.`,
    data: result,
  });
});

export const deleteContract = asyncHandler(async (req: Request, res: Response) => {
  const contractId = req.params.id as unknown as bigint;
  const result = await qcService.deleteContractByAdmin({
    adminUserId: req.user!.userId,
    contractId,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: `Contract ${result.contractNumber} deleted permanently.`,
    data: result,
  });
});
