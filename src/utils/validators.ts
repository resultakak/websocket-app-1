import { z } from 'zod';

export const eventNameSchema = z
  .string()
  .min(1, 'Event name cannot be empty')
  .max(100, 'Event name too long')
  .regex(
    /^[a-zA-Z0-9_:-]+$/,
    'Event name must contain only alphanumeric characters, underscores, hyphens, and colons'
  );

export const broadcastMessageSchema = z.object({
  type: z.enum(['broadcast', 'channel', 'user']),
  target: z.string().optional(),
  event: eventNameSchema,
  data: z.unknown(),
});

export const channelNameSchema = z
  .string()
  .min(1)
  .max(50)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Channel name must be alphanumeric with underscores and hyphens only');

export const joinChannelSchema = z.object({
  channel: channelNameSchema,
  isPrivate: z.boolean().optional().default(false),
});

export const leaveChannelSchema = z.object({
  channel: channelNameSchema,
});

export const sendMessageSchema = z.object({
  channel: channelNameSchema.optional(),
  event: eventNameSchema,
  data: z.unknown(),
  toUser: z.string().optional(),
});

export const loginSchema = z.object({
  username: z.string().min(3).max(50),
  password: z.string().min(6),
});

export type BroadcastMessageInput = z.infer<typeof broadcastMessageSchema>;
export type JoinChannelInput = z.infer<typeof joinChannelSchema>;
export type LeaveChannelInput = z.infer<typeof leaveChannelSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
