import Redis from 'ioredis';
import config from '../config';
import logger from '../utils/logger';

export class RedisService {
  private static instance: RedisService;
  private client: Redis;
  private subscriber: Redis;
  private publisher: Redis;

  private constructor() {
    const redisConfig = {
      host: config.REDIS_HOST,
      port: config.REDIS_PORT,
      password: config.REDIS_PASSWORD || undefined,
      db: config.REDIS_DB,
      retryStrategy: (times: number): number | null => {
        if (times > 10) {
          return null; // Stop retrying after 10 attempts
        }
        const delay = Math.min(times * 50, 2000);
        return delay;
      },
      maxRetriesPerRequest: 3,
    };

    this.client = new Redis(redisConfig);
    this.subscriber = new Redis(redisConfig);
    this.publisher = new Redis(redisConfig);

    this.setupEventHandlers();
  }

  private setupEventHandlers(): void {
    this.client.on('connect', () => {
      logger.info('Redis client connected');
    });

    this.client.on('error', (err) => {
      logger.error('Redis client error:', err);
    });

    this.subscriber.on('error', (err) => {
      logger.error('Redis subscriber error:', err);
    });

    this.publisher.on('error', (err) => {
      logger.error('Redis publisher error:', err);
    });
  }

  public static getInstance(): RedisService {
    if (!RedisService.instance) {
      RedisService.instance = new RedisService();
    }
    return RedisService.instance;
  }

  public getClient(): Redis {
    return this.client;
  }

  public getSubscriber(): Redis {
    return this.subscriber;
  }

  public getPublisher(): Redis {
    return this.publisher;
  }

  // User session management
  public async setUserSession(userId: string, socketId: string): Promise<void> {
    await this.client.hset('user:sessions', userId, socketId);
    await this.client.sadd(`socket:${socketId}:user`, userId);
  }

  public async getUserSession(userId: string): Promise<string | null> {
    return this.client.hget('user:sessions', userId);
  }

  public async removeUserSession(userId: string): Promise<void> {
    const socketId = await this.getUserSession(userId);
    if (socketId) {
      await this.client.del(`socket:${socketId}:user`);
    }
    await this.client.hdel('user:sessions', userId);
  }

  // Channel management
  public async addUserToChannel(userId: string, channel: string): Promise<void> {
    await this.client.sadd(`channel:${channel}:members`, userId);
    await this.client.sadd(`user:${userId}:channels`, channel);
  }

  public async removeUserFromChannel(userId: string, channel: string): Promise<void> {
    await this.client.srem(`channel:${channel}:members`, userId);
    await this.client.srem(`user:${userId}:channels`, channel);
  }

  public async getChannelMembers(channel: string): Promise<string[]> {
    return this.client.smembers(`channel:${channel}:members`);
  }

  public async getUserChannels(userId: string): Promise<string[]> {
    return this.client.smembers(`user:${userId}:channels`);
  }

  public async createChannel(
    channel: string,
    creatorId: string,
    isPrivate: boolean
  ): Promise<void> {
    await this.client.hset(`channel:${channel}:info`, {
      name: channel,
      createdBy: creatorId,
      createdAt: new Date().toISOString(),
      isPrivate: isPrivate.toString(),
    });
    await this.client.sadd('channels', channel);
  }

  public async getChannelInfo(channel: string): Promise<Record<string, string> | null> {
    const info = await this.client.hgetall(`channel:${channel}:info`);
    return Object.keys(info).length > 0 ? info : null;
  }

  public async getAllChannels(): Promise<string[]> {
    return this.client.smembers('channels');
  }

  // Online users tracking
  public async setUserOnline(userId: string, userData: string): Promise<void> {
    await this.client.hset('online:users', userId, userData);
  }

  public async setUserOffline(userId: string): Promise<void> {
    await this.client.hdel('online:users', userId);
  }

  public async getOnlineUsers(): Promise<Record<string, string>> {
    return this.client.hgetall('online:users');
  }

  public async getOnlineUserCount(): Promise<number> {
    return this.client.hlen('online:users');
  }

  // Rate limiting
  public async checkRateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
    const current = await this.client.incr(`ratelimit:${key}`);
    if (current === 1) {
      await this.client.pexpire(`ratelimit:${key}`, windowMs);
    }
    return current <= limit;
  }

  // Cleanup
  public async cleanup(): Promise<void> {
    await this.client.quit();
    await this.subscriber.quit();
    await this.publisher.quit();
    logger.info('Redis connections closed');
  }
}

export default RedisService;
