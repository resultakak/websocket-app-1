import { Router, Request, Response, NextFunction } from 'express';
import { authenticateJwt, requireAdmin } from '../middlewares/auth';
import { adminRateLimiter } from '../middlewares/rateLimiter';
import { validateBody } from '../middlewares/validation';
import {
  broadcastSchema,
  sendToUserSchema,
  sendToChannelSchema,
  createChannelSchema,
  BroadcastRequest,
  SendToUserRequest,
  SendToChannelRequest,
  CreateChannelRequest,
} from './adminSchemas';
import { connectionManager } from '../../../domain/services/ConnectionManager';
import { redisManager } from '../../redis';
import { createLogger } from '../../logging';
import { MessageType, createOutgoingMessage } from '../../../domain/value-objects/Message';

const logger = createLogger('AdminController');

// Type for the send function that will be injected
export type SendToConnectionFn = (connectionId: string, data: string) => void;

let sendToConnection: SendToConnectionFn | null = null;

/**
 * Set the function to send messages to WebSocket connections
 * This is called during WebSocket gateway initialization
 */
export function setSendFunction(fn: SendToConnectionFn): void {
  sendToConnection = fn;
}

/**
 * Send message to a specific connection
 */
function sendMessage(connectionId: string, message: unknown): void {
  if (sendToConnection) {
    sendToConnection(connectionId, JSON.stringify(message));
  }
}

/**
 * Broadcast to all local connections
 */
function broadcastToAll(data: unknown): number {
  const connectionIds = connectionManager.getAllConnectionIds();
  const message = createOutgoingMessage({ type: MessageType.MESSAGE, data });

  connectionIds.forEach((connId) => sendMessage(connId, message));
  return connectionIds.length;
}

/**
 * Send to a specific channel (local connections)
 */
function sendToChannel(channel: string, data: unknown): number {
  const connectionIds = connectionManager.getChannelConnectionIds(channel);
  const message = createOutgoingMessage({ type: MessageType.MESSAGE, data, channel });

  connectionIds.forEach((connId) => sendMessage(connId, message));
  return connectionIds.length;
}

/**
 * Send to a specific user (local connections)
 */
function sendToUser(userId: string, data: unknown): number {
  const connectionIds = connectionManager.getUserConnectionIds(userId);
  const message = createOutgoingMessage({ type: MessageType.MESSAGE, data });

  connectionIds.forEach((connId) => sendMessage(connId, message));
  return connectionIds.length;
}

/**
 * Create admin router with all endpoints
 */
export function createAdminRouter(): Router {
  const router = Router();

  // Apply authentication and rate limiting to all admin routes
  router.use(adminRateLimiter);
  router.use(authenticateJwt);
  router.use(requireAdmin);

  /**
   * POST /admin/broadcast
   * Broadcast message to all connections or a specific public channel
   */
  router.post(
    '/broadcast',
    validateBody(broadcastSchema),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const { channel, data } = req.body as BroadcastRequest;

        let localCount = 0;

        if (channel) {
          // Broadcast to specific channel
          localCount = sendToChannel(channel, data);
          // Publish to Redis for other instances
          await redisManager.publishToChannel(channel, data);
        } else {
          // Broadcast to all
          localCount = broadcastToAll(data);
          // Publish to Redis for other instances
          await redisManager.publishBroadcast(data);
        }

        logger.info(
          { channel, localRecipients: localCount, adminUser: req.user?.userId },
          'Broadcast sent'
        );

        res.json({
          success: true,
          localRecipients: localCount,
          channel: channel || 'all',
        });
      } catch (error) {
        next(error);
      }
    }
  );

  /**
   * POST /admin/send-to-user
   * Send message to a specific user
   */
  router.post(
    '/send-to-user',
    validateBody(sendToUserSchema),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const { userId, data } = req.body as SendToUserRequest;

        const localCount = sendToUser(userId, data);

        // Publish to Redis for other instances
        await redisManager.publishToUser(userId, data);

        logger.info(
          { targetUserId: userId, localRecipients: localCount, adminUser: req.user?.userId },
          'Message sent to user'
        );

        res.json({
          success: true,
          userId,
          localRecipients: localCount,
        });
      } catch (error) {
        next(error);
      }
    }
  );

  /**
   * POST /admin/send-to-channel
   * Send message to a specific channel
   */
  router.post(
    '/send-to-channel',
    validateBody(sendToChannelSchema),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const { channel, data } = req.body as SendToChannelRequest;

        const localCount = sendToChannel(channel, data);

        // Publish to Redis for other instances
        await redisManager.publishToChannel(channel, data);

        logger.info(
          { channel, localRecipients: localCount, adminUser: req.user?.userId },
          'Message sent to channel'
        );

        res.json({
          success: true,
          channel,
          localRecipients: localCount,
        });
      } catch (error) {
        next(error);
      }
    }
  );

  /**
   * POST /admin/channels
   * Create or configure a channel
   */
  router.post(
    '/channels',
    validateBody(createChannelSchema),
    (req: Request, res: Response, next: NextFunction): void => {
      try {
        const { name, isPrivate, metadata } = req.body as CreateChannelRequest;

        // Check if channel already exists
        const existing = connectionManager.getChannel(name);
        if (existing) {
          res.status(409).json({
            error: 'Conflict',
            message: `Channel '${name}' already exists`,
          });
          return;
        }

        // Create channel by having a "system" connection join temporarily
        // In practice, channels are created on-demand when users join
        logger.info(
          { channel: name, isPrivate, adminUser: req.user?.userId },
          'Channel creation requested'
        );

        res.status(201).json({
          success: true,
          channel: {
            name,
            isPrivate,
            metadata,
            createdAt: new Date().toISOString(),
          },
        });
      } catch (error) {
        next(error);
      }
    }
  );

  /**
   * GET /admin/stats
   * Get connection and channel statistics
   */
  router.get('/stats', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const localStats = connectionManager.getStats();
      let globalConnectionCount = localStats.totalConnections;

      // Try to get global count from Redis
      if (redisManager.isReady()) {
        try {
          globalConnectionCount = await redisManager.getGlobalConnectionCount();
        } catch {
          // Fall back to local count if Redis fails
        }
      }

      res.json({
        instanceId: redisManager.getInstanceId(),
        local: localStats,
        global: {
          estimatedConnections: globalConnectionCount,
        },
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
