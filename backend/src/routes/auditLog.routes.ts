import { UserRole } from '@prisma/client';
import { Router } from 'express';
import * as auditLogController from '../controllers/auditLog.controller';
import {
  authenticate,
  requirePasswordChanged,
  requireRole,
} from '../middleware/auth';
import { validate } from '../middleware/validate';
import { listAuditLogsQuerySchema } from '../validators/auditLog.validator';
import { idParamSchema } from '../validators/common.validator';

const router = Router();

// Strictly read-only, ADMIN-only audit log endpoints (no POST/PUT/PATCH/DELETE)
router.use(authenticate, requirePasswordChanged, requireRole(UserRole.ADMIN));

router.get(
  '/',
  validate({ query: listAuditLogsQuerySchema }),
  auditLogController.listAuditLogs
);

router.get(
  '/:id',
  validate({ params: idParamSchema }),
  auditLogController.getAuditLogDetail
);

export default router;
