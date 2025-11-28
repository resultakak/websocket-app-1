/**
 * Represents a channel/room that users can join
 */
export interface Channel {
  name: string;
  isPrivate: boolean;
  members: Set<string>; // Connection IDs
  createdAt: Date;
  metadata?: Record<string, unknown>;
}

/**
 * Channel types
 */
export enum ChannelType {
  PUBLIC = 'public',
  PRIVATE = 'private',
  USER = 'user', // Private channel for a specific user: channel:user:{userId}
}

/**
 * Create a new channel entity
 */
export function createChannel(params: {
  name: string;
  isPrivate?: boolean;
  metadata?: Record<string, unknown>;
}): Channel {
  return {
    name: params.name,
    isPrivate: params.isPrivate ?? false,
    members: new Set<string>(),
    createdAt: new Date(),
    metadata: params.metadata,
  };
}

/**
 * Helper to get user's private channel name
 */
export function getUserChannelName(userId: string): string {
  return `channel:user:${userId}`;
}
