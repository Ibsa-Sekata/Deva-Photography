import { Request, Response, Router } from 'express';

function handleRetiredFeature(_req: Request, res: Response): void {
  res.status(410).json({
    success: false,
    code: 'FEATURE_RETIRED',
    message:
      'Online photography uploads, galleries, and photographer workspaces have been retired. Photograph delivery is managed externally via Telegram and tracked under Deliveries.',
  });
}

export const retiredFeaturesRouter = Router();
retiredFeaturesRouter.all('/photographer', handleRetiredFeature);
retiredFeaturesRouter.all('/photographer/*', handleRetiredFeature);
retiredFeaturesRouter.all('/jobs', handleRetiredFeature);
retiredFeaturesRouter.all('/jobs/*', handleRetiredFeature);
retiredFeaturesRouter.all('/photos', handleRetiredFeature);
retiredFeaturesRouter.all('/photos/*', handleRetiredFeature);
retiredFeaturesRouter.all('/galleries', handleRetiredFeature);
retiredFeaturesRouter.all('/galleries/*', handleRetiredFeature);
retiredFeaturesRouter.all('/revisions', handleRetiredFeature);
retiredFeaturesRouter.all('/revisions/*', handleRetiredFeature);

export const adminRetiredFeaturesRouter = Router();
adminRetiredFeaturesRouter.all('/jobs', handleRetiredFeature);
adminRetiredFeaturesRouter.all('/jobs/*', handleRetiredFeature);
adminRetiredFeaturesRouter.all('/photos', handleRetiredFeature);
adminRetiredFeaturesRouter.all('/photos/*', handleRetiredFeature);
