import { Connection, createConnection } from '../entities/Connection';
import { Channel, createChannel, getUserChannelName } from '../entities/Channel';
import { createLogger } from '../../infrastructure/logging';

const logger = createLogger('ConnectionManager');

/**
 * Manages WebSocket connections and channels in memory
 * This is the local instance registry - Redis handles cross-instance coordination
 */
export class ConnectionManager {
  private connections: Map<string, Connection> = new Map();
  private userConnections: Map<string, Set<string>> = new Map(); // userId -> connectionIds
  private channels: Map<string, Channel> = new Map();

  /**
   * Register a new connection
   */
  addConnection(params: {
    connectionId: string;
    userId: string;
    roles: string[];
    metadata?: Record<string, unknown>;
  }): Connection {
    const connection = createConnection({
      id: params.connectionId,
      userId: params.userId,
      roles: params.roles,
      metadata: params.metadata,
    });

    this.connections.set(params.connectionId, connection);

    // Track user's connections
    let userConns = this.userConnections.get(params.userId);
    if (!userConns) {
      userConns = new Set();
      this.userConnections.set(params.userId, userConns);
    }
    userConns.add(params.connectionId);

    // Auto-join user's private channel
    const userChannel = getUserChannelName(params.userId);
    this.joinChannel(params.connectionId, userChannel, true);

    logger.info(
      { connectionId: params.connectionId, userId: params.userId },
      'Connection registered'
    );

    return connection;
  }

  /**
   * Remove a connection
   */
  removeConnection(connectionId: string): void {
    const connection = this.connections.get(connectionId);
    if (!connection) return;

    // Leave all channels
    for (const channelName of connection.channels) {
      this.leaveChannel(connectionId, channelName);
    }

    // Remove from user connections tracking
    const userConns = this.userConnections.get(connection.userId);
    if (userConns) {
      userConns.delete(connectionId);
      if (userConns.size === 0) {
        this.userConnections.delete(connection.userId);
      }
    }

    this.connections.delete(connectionId);

    logger.info(
      { connectionId, userId: connection.userId },
      'Connection removed'
    );
  }

  /**
   * Get a connection by ID
   */
  getConnection(connectionId: string): Connection | undefined {
    return this.connections.get(connectionId);
  }

  /**
   * Get all connection IDs for a user
   */
  getUserConnectionIds(userId: string): string[] {
    const userConns = this.userConnections.get(userId);
    return userConns ? Array.from(userConns) : [];
  }

  /**
   * Join a channel
   */
  joinChannel(connectionId: string, channelName: string, isPrivate = false): boolean {
    const connection = this.connections.get(connectionId);
    if (!connection) {
      logger.warn({ connectionId, channelName }, 'Cannot join channel: connection not found');
      return false;
    }

    // Get or create channel
    let channel = this.channels.get(channelName);
    if (!channel) {
      channel = createChannel({ name: channelName, isPrivate });
      this.channels.set(channelName, channel);
    }

    // Add connection to channel
    channel.members.add(connectionId);
    connection.channels.add(channelName);

    logger.debug(
      { connectionId, channelName, userId: connection.userId },
      'Connection joined channel'
    );

    return true;
  }

  /**
   * Leave a channel
   */
  leaveChannel(connectionId: string, channelName: string): boolean {
    const connection = this.connections.get(connectionId);
    const channel = this.channels.get(channelName);

    if (!connection || !channel) {
      return false;
    }

    channel.members.delete(connectionId);
    connection.channels.delete(channelName);

    // Clean up empty channels (except user channels which are auto-created)
    if (channel.members.size === 0 && !channelName.startsWith('channel:user:')) {
      this.channels.delete(channelName);
    }

    logger.debug(
      { connectionId, channelName, userId: connection.userId },
      'Connection left channel'
    );

    return true;
  }

  /**
   * Get all connection IDs in a channel
   */
  getChannelConnectionIds(channelName: string): string[] {
    const channel = this.channels.get(channelName);
    return channel ? Array.from(channel.members) : [];
  }

  /**
   * Get all connection IDs (for broadcast)
   */
  getAllConnectionIds(): string[] {
    return Array.from(this.connections.keys());
  }

  /**
   * Get channel by name
   */
  getChannel(channelName: string): Channel | undefined {
    return this.channels.get(channelName);
  }

  /**
   * Get all channel names
   */
  getChannelNames(): string[] {
    return Array.from(this.channels.keys());
  }

  /**
   * Get statistics
   */
  getStats(): {
    totalConnections: number;
    totalUsers: number;
    totalChannels: number;
    channelStats: Array<{ name: string; memberCount: number }>;
  } {
    const channelStats = Array.from(this.channels.entries()).map(([name, channel]) => ({
      name,
      memberCount: channel.members.size,
    }));

    return {
      totalConnections: this.connections.size,
      totalUsers: this.userConnections.size,
      totalChannels: this.channels.size,
      channelStats,
    };
  }

  /**
   * Clear all connections and channels (for testing)
   */
  clear(): void {
    this.connections.clear();
    this.userConnections.clear();
    this.channels.clear();
  }
}

// Export singleton instance
export const connectionManager = new ConnectionManager();
