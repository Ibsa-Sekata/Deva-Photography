import { Router } from 'express';
import { UserRole } from '@prisma/client';
import {
  authenticate,
  requirePasswordChanged,
  requireRole,
} from '../middleware/auth';
import * as studioController from '../controllers/studio.controller';

const router = Router();

// Per SRS §6.3: only CUSTOMER and ADMIN may view bank account transfer details (PHOTOGRAPHER is excluded)
router.get(
  '/',
  authenticate,
  requirePasswordChanged,
  requireRole(UserRole.CUSTOMER, UserRole.ADMIN),
  studioController.listCustomerBankAccounts
);

export default router;
