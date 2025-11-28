import { Router, Request, Response } from 'express';
import { SocketService } from '../services/socket.service';

const router = Router();

/**
 * @route GET /api/health
 * @desc Health check endpoint
 */
router.get('/', (_req: Request, res: Response): void => {
  res.json({
    success: true,
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

/**
 * @route GET /api/health/ready
 * @desc Readiness check endpoint
 */
router.get('/ready', async (_req: Request, res: Response): Promise<void> => {
  try {
    const socketService = SocketService.getInstance();
    const io = socketService.getIO();

    if (!io) {
      res.status(503).json({
        success: false,
        status: 'not ready',
        message: 'Socket.IO not initialized',
      });
      return;
    }

    res.json({
      success: true,
      status: 'ready',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(503).json({
      success: false,
      status: 'not ready',
      message: 'Service not ready',
    });
  }
});

/**
 * @route GET /api/health/live
 * @desc Liveness check endpoint
 */
router.get('/live', (_req: Request, res: Response): void => {
  res.json({
    success: true,
    status: 'alive',
    timestamp: new Date().toISOString(),
  });
});

export default router;
