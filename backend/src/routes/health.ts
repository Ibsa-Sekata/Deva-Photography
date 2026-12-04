import { Router, Request, Response } from 'express';
import { prisma } from '../config/prisma';

const router = Router();

/**
 * GET /api/health
 * Returns the status of the API server and database connection.
 */
router.get('/health', async (_req: Request, res: Response) => {
  let dbStatus: 'connected' | 'unreachable' = 'unreachable';

  try {
    // A lightweight query that doesn't require any application tables
    await prisma.$queryRaw`SELECT 1`;
    dbStatus = 'connected';
  } catch {
    dbStatus = 'unreachable';
  }

  const payload = {
    success: dbStatus === 'connected',
    status: dbStatus === 'connected' ? 'ok' : 'degraded',
    message: dbStatus === 'connected' ? 'PSMS API is running' : 'Database unreachable',
    database: dbStatus,
    timestamp: new Date().toISOString(),
  };

  const httpStatus = dbStatus === 'connected' ? 200 : 503;
  res.status(httpStatus).json(payload);
});

export default router;
