import Redis from 'ioredis';
import { config } from '../../config';
import { createLogger } from '../logging';

const logger = createLogger('RedisClient');

/**
 * Redis pub/sub message structure
 */
export interface RedisPubSubMessage {
  type: 'broadcast' | 'channel' | 'user';
  channel?: string;
  userId?: string;
  data: unknown;
  sourceInstanceId: string;
  timestamp: string;
}

/**
 * Redis client manager for pub/sub and data storage
 */
export class RedisManager {
  private publisher: Redis | null = null;
  private subscriber: Redis | null = null;
  private readonly instanceId: string;
  private messageHandler: ((message: RedisPubSubMessage) => void) | null = null;
  private isConnected = false;

  constructor() {
    // Generate unique instance ID for this service instance
    this.instanceId = `instance-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
  }

  /**
   * Initialize Redis connections
   */
  async connect(): Promise<void> {
    if (this.isConnected) return;

    try {
      // Create publisher connection
      this.publisher = new Redis(config.REDIS_URL, {
        maxRetriesPerRequest: 3,
        lazyConnect: true,
      });

      // Create subscriber connection (separate connection for pub/sub)
      this.subscriber = new Redis(config.REDIS_URL, {
        maxRetriesPerRequest: 3,
        lazyConnect: true,
      });

      // Connect both clients
      await Promise.all([this.publisher.connect(), this.subscriber.connect()]);

      // Set up subscriber message handler
      this.subscriber.on('message', (_channel: string, message: string) => {
        this.handleMessage(message);
      });

      // Subscribe to the gateway channel
      await this.subscriber.subscribe('ws:gateway');

      this.isConnected = true;
      logger.info({ instanceId: this.instanceId }, 'Redis connected');
    } catch (error) {
      logger.error({ error }, 'Failed to connect to Redis');
      throw error;
    }
  }

  /**
   * Disconnect from Redis
   */
  async disconnect(): Promise<void> {
    if (!this.isConnected) return;

    try {
      if (this.subscriber) {
        await this.subscriber.unsubscribe('ws:gateway');
        await this.subscriber.quit();
        this.subscriber = null;
      }

      if (this.publisher) {
        await this.publisher.quit();
        this.publisher = null;
      }

      this.isConnected = false;
      logger.info('Redis disconnected');
    } catch (error) {
      logger.error({ error }, 'Error disconnecting from Redis');
    }
  }

  /**
   * Set message handler for incoming pub/sub messages
   */
  onMessage(handler: (message: RedisPubSubMessage) => void): void {
    this.messageHandler = handler;
  }

  /**
   * Handle incoming message from Redis pub/sub
   */
  private handleMessage(messageStr: string): void {
    try {
      const message: RedisPubSubMessage = JSON.parse(messageStr);

      // Ignore messages from this instance
      if (message.sourceInstanceId === this.instanceId) {
        return;
      }

      if (this.messageHandler) {
        this.messageHandler(message);
      }
    } catch (error) {
      logger.error({ error, message: messageStr }, 'Failed to parse Redis message');
    }
  }

  /**
   * Publish a message to all instances
   */
  async publish(message: Omit<RedisPubSubMessage, 'sourceInstanceId' | 'timestamp'>): Promise<void> {
    if (!this.publisher) {
      logger.warn('Cannot publish: Redis not connected');
      return;
    }

    const fullMessage: RedisPubSubMessage = {
      ...message,
      sourceInstanceId: this.instanceId,
      timestamp: new Date().toISOString(),
    };

    await this.publisher.publish('ws:gateway', JSON.stringify(fullMessage));
  }

  /**
   * Publish broadcast message
   */
  async publishBroadcast(data: unknown): Promise<void> {
    await this.publish({ type: 'broadcast', data });
  }

  /**
   * Publish message to a specific channel
   */
  async publishToChannel(channel: string, data: unknown): Promise<void> {
    await this.publish({ type: 'channel', channel, data });
  }

  /**
   * Publish message to a specific user
   */
  async publishToUser(userId: string, data: unknown): Promise<void> {
    await this.publish({ type: 'user', userId, data });
  }

  /**
   * Get instance ID
   */
  getInstanceId(): string {
    return this.instanceId;
  }

  /**
   * Check if connected
   */
  isReady(): boolean {
    return this.isConnected;
  }

  /**
   * Store connection info in Redis (for cross-instance visibility)
   */
  async registerConnection(connectionId: string, userId: string): Promise<void> {
    if (!this.publisher) return;

    const key = `connection:${connectionId}`;
    await this.publisher.hset(key, {
      userId,
      instanceId: this.instanceId,
      connectedAt: new Date().toISOString(),
    });
    await this.publisher.expire(key, 86400); // 24 hour TTL
  }

  /**
   * Remove connection info from Redis
   */
  async unregisterConnection(connectionId: string): Promise<void> {
    if (!this.publisher) return;
    await this.publisher.del(`connection:${connectionId}`);
  }

  /**
   * Get global connection count (approximate)
   */
  async getGlobalConnectionCount(): Promise<number> {
    if (!this.publisher) return 0;
    const keys = await this.publisher.keys('connection:*');
    return keys.length;
  }
}

// Export singleton instance
export const redisManager = new RedisManager();
