import { Router, Request, Response } from 'express';
import { redisManager } from '../../redis';

/**
 * Create health check router
 */
export function createHealthRouter(): Router {
  const router = Router();

  /**
   * GET /health
   * Basic health check - always returns OK if the server is running
   */
  router.get('/health', (_req: Request, res: Response): void => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  /**
   * GET /ready
   * Readiness check - returns OK if the service is ready to accept traffic
   */
  router.get('/ready', (_req: Request, res: Response): void => {
    const redisReady = redisManager.isReady();

    if (redisReady) {
      res.json({
        status: 'ready',
        redis: 'connected',
        timestamp: new Date().toISOString(),
      });
    } else {
      res.status(503).json({
        status: 'not ready',
        redis: 'disconnected',
        timestamp: new Date().toISOString(),
      });
    }
  });

  return router;
}
