import { Request, Response } from 'express';
import { asyncHandler } from '../utils/asyncHandler';
import * as serviceService from '../services/service.service';

export const listPublicServices = asyncHandler(async (_req: Request, res: Response) => {
  const services = await serviceService.listPublicServices();
  res.status(200).json({ success: true, data: { services } });
});

export const getPublicServiceById = asyncHandler(async (req: Request, res: Response) => {
  const serviceId = req.params.id as unknown as bigint;
  const service = await serviceService.getPublicServiceById(serviceId);
  res.status(200).json({ success: true, data: { service } });
});

export const listAdminServices = asyncHandler(async (req: Request, res: Response) => {
  const isActive = req.query.isActive as unknown as boolean | undefined;
  const services = await serviceService.listAdminServices(isActive);
  res.status(200).json({ success: true, data: { services } });
});

export const getAdminServiceById = asyncHandler(async (req: Request, res: Response) => {
  const serviceId = req.params.id as unknown as bigint;
  const service = await serviceService.getAdminServiceById(serviceId);
  res.status(200).json({ success: true, data: { service } });
});

export const createService = asyncHandler(async (req: Request, res: Response) => {
  const service = await serviceService.createService({
    adminUserId: req.user!.userId,
    data: req.body,
    ipAddress: req.ip,
  });
  res.status(201).json({
    success: true,
    message: 'Service created successfully.',
    data: { service },
  });
});

export const updateService = asyncHandler(async (req: Request, res: Response) => {
  const serviceId = req.params.id as unknown as bigint;
  const service = await serviceService.updateService({
    adminUserId: req.user!.userId,
    serviceId,
    data: req.body,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: 'Service updated successfully.',
    data: { service },
  });
});

export const deactivateService = asyncHandler(async (req: Request, res: Response) => {
  const serviceId = req.params.id as unknown as bigint;
  const service = await serviceService.setServiceActiveStatus({
    adminUserId: req.user!.userId,
    serviceId,
    isActive: false,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: 'Service deactivated successfully.',
    data: { service },
  });
});

export const reactivateService = asyncHandler(async (req: Request, res: Response) => {
  const serviceId = req.params.id as unknown as bigint;
  const service = await serviceService.setServiceActiveStatus({
    adminUserId: req.user!.userId,
    serviceId,
    isActive: true,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: 'Service reactivated successfully.',
    data: { service },
  });
});

export const getServiceDeleteSummary = asyncHandler(async (req: Request, res: Response) => {
  const serviceId = req.params.id as unknown as bigint;
  const summary = await serviceService.getServiceDeleteSummary(serviceId);
  res.status(200).json({ success: true, data: summary });
});

export const deleteService = asyncHandler(async (req: Request, res: Response) => {
  const serviceId = req.params.id as unknown as bigint;
  const result = await serviceService.deleteServiceByAdmin({
    adminUserId: req.user!.userId,
    serviceId,
    ipAddress: req.ip,
  });
  res.status(200).json({
    success: true,
    message: `Service "${result.name}" deleted permanently.`,
    data: result,
  });
});
