import { Router } from 'express';
import * as publicLandingController from '../controllers/publicLanding.controller';
import * as studioController from '../controllers/studio.controller';

const router = Router();

router.get('/landing', publicLandingController.getPublicLanding);
router.get('/availability', studioController.getPublicAvailability);

export default router;
