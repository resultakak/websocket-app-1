import { z } from 'zod';

/**
 * Broadcast message request schema
 */
export const broadcastSchema = z.object({
  channel: z.string().min(1).max(100).optional(),
  data: z.unknown(),
});

/**
 * Send to user request schema
 */
export const sendToUserSchema = z.object({
  userId: z.string().min(1).max(100),
  data: z.unknown(),
});

/**
 * Send to channel request schema
 */
export const sendToChannelSchema = z.object({
  channel: z.string().min(1).max(100),
  data: z.unknown(),
});

/**
 * Create channel request schema
 */
export const createChannelSchema = z.object({
  name: z.string().min(1).max(100),
  isPrivate: z.boolean().optional().default(false),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type BroadcastRequest = z.infer<typeof broadcastSchema>;
export type SendToUserRequest = z.infer<typeof sendToUserSchema>;
export type SendToChannelRequest = z.infer<typeof sendToChannelSchema>;
export type CreateChannelRequest = z.infer<typeof createChannelSchema>;
