import { Router } from 'express';
import * as publicLandingController from '../controllers/publicLanding.controller';

const router = Router();

router.get('/landing', publicLandingController.getPublicLanding);

export default router;
