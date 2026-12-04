import { Request, Response } from 'express';
import * as auditLogService from '../services/auditLog.service';
import { asyncHandler } from '../utils/asyncHandler';
import { ListAuditLogsQuery } from '../validators/auditLog.validator';

export const listAuditLogs = asyncHandler(async (req: Request, res: Response) => {
  const data = await auditLogService.listAuditLogs(
    req.query as unknown as ListAuditLogsQuery
  );
  res.status(200).json({ success: true, data });
});

export const getAuditLogDetail = asyncHandler(async (req: Request, res: Response) => {
  const auditLogId = req.params.id as unknown as bigint;
  const auditLog = await auditLogService.getAuditLogById(auditLogId);
  res.status(200).json({ success: true, data: { auditLog } });
});
