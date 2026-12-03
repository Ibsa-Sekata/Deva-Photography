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
    success: true,
    status: 'ok',
    message: 'PSMS API is running',
    database: dbStatus,
    timestamp: new Date().toISOString(),
  };

  const httpStatus = dbStatus === 'connected' ? 200 : 200; // still return 200 so frontend loads
  res.status(httpStatus).json(payload);
});

export default router;
