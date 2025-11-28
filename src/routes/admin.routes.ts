import { Router, Request, Response } from 'express';
import { SocketService } from '../services/socket.service';
import { RedisService } from '../services/redis.service';
import { adminApiKeyMiddleware } from '../middleware/http.auth';
import { broadcastMessageSchema } from '../utils/validators';
import logger from '../utils/logger';

const router = Router();

// Apply admin API key authentication to all routes
router.use(adminApiKeyMiddleware);

/**
 * @route POST /api/admin/broadcast
 * @desc Broadcast message to all users, channel, or specific user
 */
router.post('/broadcast', async (req: Request, res: Response): Promise<void> => {
  try {
    const result = broadcastMessageSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({
        success: false,
        error: 'Invalid broadcast data',
        details: result.error.format(),
      });
      return;
    }

    const { type, target, event, data } = result.data;
    const socketService = SocketService.getInstance();

    const messagePayload = {
      event,
      data,
      timestamp: new Date().toISOString(),
      source: 'admin',
    };

    switch (type) {
      case 'broadcast':
        await socketService.broadcastToAll(event, messagePayload);
        break;
      case 'channel':
        if (!target) {
          res.status(400).json({
            success: false,
            error: 'Channel name required for channel broadcast',
          });
          return;
        }
        await socketService.broadcastToChannel(target, event, messagePayload);
        break;
      case 'user':
        if (!target) {
          res.status(400).json({
            success: false,
            error: 'User ID required for user broadcast',
          });
          return;
        }
        await socketService.sendToUser(target, event, messagePayload);
        break;
      default:
        res.status(400).json({
          success: false,
          error: 'Invalid broadcast type',
        });
        return;
    }

    logger.info(`Admin broadcast: type=${type}, target=${target || 'all'}, event=${event}`);

    res.json({
      success: true,
      message: `Message broadcasted successfully to ${type === 'broadcast' ? 'all users' : target}`,
    });
  } catch (error) {
    logger.error('Broadcast error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to broadcast message',
    });
  }
});

/**
 * @route GET /api/admin/stats
 * @desc Get server statistics
 */
router.get('/stats', async (_req: Request, res: Response): Promise<void> => {
  try {
    const socketService = SocketService.getInstance();
    const stats = await socketService.getStats();

    res.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    logger.error('Stats error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get stats',
    });
  }
});

/**
 * @route GET /api/admin/users
 * @desc Get online users
 */
router.get('/users', async (_req: Request, res: Response): Promise<void> => {
  try {
    const redisService = RedisService.getInstance();
    const onlineUsers = await redisService.getOnlineUsers();

    const users = Object.entries(onlineUsers).map(([userId, data]) => {
      const parsed = JSON.parse(data);
      return { userId, ...parsed };
    });

    res.json({
      success: true,
      data: { users, count: users.length },
    });
  } catch (error) {
    logger.error('Get users error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get users',
    });
  }
});

/**
 * @route GET /api/admin/channels
 * @desc Get all channels
 */
router.get('/channels', async (_req: Request, res: Response): Promise<void> => {
  try {
    const redisService = RedisService.getInstance();
    const channels = await redisService.getAllChannels();

    const channelInfos = await Promise.all(
      channels.map(async (channel) => {
        const info = await redisService.getChannelInfo(channel);
        const members = await redisService.getChannelMembers(channel);
        return { name: channel, ...info, members, memberCount: members.length };
      })
    );

    res.json({
      success: true,
      data: { channels: channelInfos, count: channelInfos.length },
    });
  } catch (error) {
    logger.error('Get channels error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get channels',
    });
  }
});

/**
 * @route POST /api/admin/channel/:channel/broadcast
 * @desc Broadcast to specific channel
 */
router.post('/channel/:channel/broadcast', async (req: Request, res: Response): Promise<void> => {
  try {
    const { channel } = req.params;
    const { event, data } = req.body;

    if (!event) {
      res.status(400).json({
        success: false,
        error: 'Event name required',
      });
      return;
    }

    const socketService = SocketService.getInstance();
    await socketService.broadcastToChannel(channel, event, {
      data,
      timestamp: new Date().toISOString(),
      source: 'admin',
    });

    logger.info(`Admin channel broadcast: channel=${channel}, event=${event}`);

    res.json({
      success: true,
      message: `Message broadcasted to channel ${channel}`,
    });
  } catch (error) {
    logger.error('Channel broadcast error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to broadcast to channel',
    });
  }
});

/**
 * @route POST /api/admin/user/:userId/send
 * @desc Send message to specific user
 */
router.post('/user/:userId/send', async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId } = req.params;
    const { event, data } = req.body;

    if (!event) {
      res.status(400).json({
        success: false,
        error: 'Event name required',
      });
      return;
    }

    const socketService = SocketService.getInstance();
    await socketService.sendToUser(userId, event, {
      data,
      timestamp: new Date().toISOString(),
      source: 'admin',
    });

    logger.info(`Admin user send: userId=${userId}, event=${event}`);

    res.json({
      success: true,
      message: `Message sent to user ${userId}`,
    });
  } catch (error) {
    logger.error('User send error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to send message to user',
    });
  }
});

export default router;
