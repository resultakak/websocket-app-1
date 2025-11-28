import { Server, Socket } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { RedisService } from './redis.service';
import { AuthenticatedSocket } from '../middleware/socket.auth';
import logger from '../utils/logger';
import {
  eventNameSchema,
  joinChannelSchema,
  leaveChannelSchema,
  sendMessageSchema,
} from '../utils/validators';

export class SocketService {
  private static instance: SocketService;
  private io: Server | null = null;
  private redisService: RedisService;

  private constructor() {
    this.redisService = RedisService.getInstance();
  }

  public static getInstance(): SocketService {
    if (!SocketService.instance) {
      SocketService.instance = new SocketService();
    }
    return SocketService.instance;
  }

  public async initialize(io: Server): Promise<void> {
    this.io = io;

    // Setup Redis adapter for horizontal scaling
    const pubClient = this.redisService.getPublisher();
    const subClient = this.redisService.getSubscriber();

    io.adapter(createAdapter(pubClient, subClient));
    logger.info('Socket.IO Redis adapter initialized');

    this.setupEventHandlers();
  }

  private setupEventHandlers(): void {
    if (!this.io) return;

    this.io.on('connection', async (socket: Socket) => {
      const authSocket = socket as AuthenticatedSocket;
      const { user } = authSocket;

      logger.info(`User ${user.username} connected with socket ${socket.id}`);

      // Track user session in Redis
      await this.redisService.setUserSession(user.id, socket.id);
      await this.redisService.setUserOnline(
        user.id,
        JSON.stringify({
          socketId: socket.id,
          username: user.username,
          role: user.role,
          connectedAt: new Date().toISOString(),
        })
      );

      // Emit connection success
      socket.emit('connected', {
        socketId: socket.id,
        user: {
          id: user.id,
          username: user.username,
          role: user.role,
        },
      });

      // Join user's personal room
      socket.join(`user:${user.id}`);

      // Restore user's channels
      const userChannels = await this.redisService.getUserChannels(user.id);
      for (const channel of userChannels) {
        socket.join(channel);
      }

      // Setup socket event listeners
      this.setupSocketEvents(authSocket);
    });
  }

  private setupSocketEvents(socket: AuthenticatedSocket): void {
    const { user } = socket;

    // Join channel
    socket.on('join:channel', async (data: unknown, callback?: (response: unknown) => void) => {
      try {
        const result = joinChannelSchema.safeParse(data);
        if (!result.success) {
          const response = { success: false, error: 'Invalid channel data' };
          if (callback) callback(response);
          return;
        }

        const { channel, isPrivate } = result.data;

        // Check if channel exists, if not create it
        const channelInfo = await this.redisService.getChannelInfo(channel);
        if (!channelInfo) {
          await this.redisService.createChannel(channel, user.id, isPrivate);
        }

        // Add user to channel
        await this.redisService.addUserToChannel(user.id, channel);
        socket.join(channel);

        logger.info(`User ${user.username} joined channel ${channel}`);

        // Notify channel members
        socket.to(channel).emit('channel:user:joined', {
          channel,
          user: { id: user.id, username: user.username },
        });

        const response = { success: true, channel };
        if (callback) callback(response);
      } catch (error) {
        logger.error('Error joining channel:', error);
        const response = { success: false, error: 'Failed to join channel' };
        if (callback) callback(response);
      }
    });

    // Leave channel
    socket.on('leave:channel', async (data: unknown, callback?: (response: unknown) => void) => {
      try {
        const result = leaveChannelSchema.safeParse(data);
        if (!result.success) {
          const response = { success: false, error: 'Invalid channel data' };
          if (callback) callback(response);
          return;
        }

        const { channel } = result.data;

        await this.redisService.removeUserFromChannel(user.id, channel);
        socket.leave(channel);

        logger.info(`User ${user.username} left channel ${channel}`);

        // Notify channel members
        socket.to(channel).emit('channel:user:left', {
          channel,
          user: { id: user.id, username: user.username },
        });

        const response = { success: true, channel };
        if (callback) callback(response);
      } catch (error) {
        logger.error('Error leaving channel:', error);
        const response = { success: false, error: 'Failed to leave channel' };
        if (callback) callback(response);
      }
    });

    // Send message to channel or user
    socket.on('message', async (data: unknown, callback?: (response: unknown) => void) => {
      try {
        const result = sendMessageSchema.safeParse(data);
        if (!result.success) {
          const response = { success: false, error: 'Invalid message data' };
          if (callback) callback(response);
          return;
        }

        const { channel, event, data: messageData, toUser } = result.data;

        const messagePayload = {
          from: { id: user.id, username: user.username },
          event,
          data: messageData,
          timestamp: new Date().toISOString(),
        };

        if (toUser) {
          // Send to specific user
          const targetSocketId = await this.redisService.getUserSession(toUser);
          if (targetSocketId) {
            this.io?.to(`user:${toUser}`).emit('message', messagePayload);
            logger.debug(`Message from ${user.username} to user ${toUser}`);
          }
        } else if (channel) {
          // Send to channel
          socket.to(channel).emit('message', { ...messagePayload, channel });
          logger.debug(`Message from ${user.username} to channel ${channel}`);
        } else {
          const response = { success: false, error: 'No target specified' };
          if (callback) callback(response);
          return;
        }

        const response = { success: true };
        if (callback) callback(response);
      } catch (error) {
        logger.error('Error sending message:', error);
        const response = { success: false, error: 'Failed to send message' };
        if (callback) callback(response);
      }
    });

    // Get online users
    socket.on('get:online:users', async (callback?: (response: unknown) => void) => {
      try {
        const onlineUsers = await this.redisService.getOnlineUsers();
        const users = Object.entries(onlineUsers).map(([userId, data]) => {
          const parsed = JSON.parse(data);
          return { userId, ...parsed };
        });
        const response = { success: true, users };
        if (callback) callback(response);
      } catch (error) {
        logger.error('Error getting online users:', error);
        const response = { success: false, error: 'Failed to get online users' };
        if (callback) callback(response);
      }
    });

    // Get channels
    socket.on('get:channels', async (callback?: (response: unknown) => void) => {
      try {
        const channels = await this.redisService.getAllChannels();
        const channelInfos = await Promise.all(
          channels.map(async (channel) => {
            const info = await this.redisService.getChannelInfo(channel);
            const members = await this.redisService.getChannelMembers(channel);
            return { ...info, memberCount: members.length };
          })
        );
        const response = { success: true, channels: channelInfos };
        if (callback) callback(response);
      } catch (error) {
        logger.error('Error getting channels:', error);
        const response = { success: false, error: 'Failed to get channels' };
        if (callback) callback(response);
      }
    });

    // Ping/Pong for connection health
    socket.on('ping', (callback?: (response: unknown) => void) => {
      const response = { pong: true, timestamp: Date.now() };
      if (callback) callback(response);
    });

    // Disconnect handling
    socket.on('disconnect', async (reason) => {
      logger.info(`User ${user.username} disconnected: ${reason}`);

      await this.redisService.removeUserSession(user.id);
      await this.redisService.setUserOffline(user.id);

      // Notify user's channels about disconnection
      const userChannels = await this.redisService.getUserChannels(user.id);
      for (const channel of userChannels) {
        socket.to(channel).emit('channel:user:offline', {
          channel,
          user: { id: user.id, username: user.username },
        });
      }
    });
  }

  // Admin broadcast methods
  private validateEventName(event: string): void {
    const result = eventNameSchema.safeParse(event);
    if (!result.success) {
      throw new Error(`Invalid event name: ${result.error.message}`);
    }
  }

  public async broadcastToAll(event: string, data: unknown): Promise<void> {
    if (!this.io) throw new Error('Socket.IO not initialized');
    this.validateEventName(event);
    this.io.emit(event, data);
    logger.info(`Broadcast to all: ${event}`);
  }

  public async broadcastToChannel(channel: string, event: string, data: unknown): Promise<void> {
    if (!this.io) throw new Error('Socket.IO not initialized');
    this.validateEventName(event);
    this.io.to(channel).emit(event, data);
    logger.info(`Broadcast to channel ${channel}: ${event}`);
  }

  public async sendToUser(userId: string, event: string, data: unknown): Promise<void> {
    if (!this.io) throw new Error('Socket.IO not initialized');
    this.validateEventName(event);
    this.io.to(`user:${userId}`).emit(event, data);
    logger.info(`Send to user ${userId}: ${event}`);
  }

  public async getStats(): Promise<{
    totalConnections: number;
    activeUsers: number;
    channels: string[];
    uptime: number;
  }> {
    const sockets = await this.io?.fetchSockets();
    const channels = await this.redisService.getAllChannels();
    const activeUsers = await this.redisService.getOnlineUserCount();

    return {
      totalConnections: sockets?.length || 0,
      activeUsers,
      channels,
      uptime: process.uptime(),
    };
  }

  public getIO(): Server | null {
    return this.io;
  }
}

export default SocketService;
