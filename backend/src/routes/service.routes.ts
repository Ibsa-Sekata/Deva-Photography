import { Router } from 'express';
import { validate } from '../middleware/validate';
import * as serviceController from '../controllers/service.controller';
import { idParamSchema } from '../validators/common.validator';

const router = Router();

// Public catalogue routes (active services & active packages only)
router.get('/', serviceController.listPublicServices);

router.get(
  '/:id',
  validate({ params: idParamSchema }),
  serviceController.getPublicServiceById
);

export default router;
