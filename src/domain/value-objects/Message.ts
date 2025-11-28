import { z } from 'zod';

/**
 * Message types supported by the WebSocket gateway
 */
export enum MessageType {
  // Client -> Server
  JOIN_CHANNEL = 'join_channel',
  LEAVE_CHANNEL = 'leave_channel',
  SEND_MESSAGE = 'send_message',
  PING = 'ping',

  // Server -> Client
  CHANNEL_JOINED = 'channel_joined',
  CHANNEL_LEFT = 'channel_left',
  MESSAGE = 'message',
  ERROR = 'error',
  PONG = 'pong',
  CONNECTED = 'connected',
}

/**
 * Base WebSocket message structure
 */
export const baseMessageSchema = z.object({
  type: z.nativeEnum(MessageType),
  timestamp: z.string().datetime().optional(),
});

/**
 * Join channel request
 */
export const joinChannelSchema = baseMessageSchema.extend({
  type: z.literal(MessageType.JOIN_CHANNEL),
  channel: z.string().min(1).max(100),
});

/**
 * Leave channel request
 */
export const leaveChannelSchema = baseMessageSchema.extend({
  type: z.literal(MessageType.LEAVE_CHANNEL),
  channel: z.string().min(1).max(100),
});

/**
 * Send message request (client to server)
 */
export const sendMessageSchema = baseMessageSchema.extend({
  type: z.literal(MessageType.SEND_MESSAGE),
  channel: z.string().min(1).max(100).optional(),
  content: z.unknown(),
});

/**
 * Ping message
 */
export const pingSchema = baseMessageSchema.extend({
  type: z.literal(MessageType.PING),
});

/**
 * Incoming message schema (union of all client messages)
 */
export const incomingMessageSchema = z.discriminatedUnion('type', [
  joinChannelSchema,
  leaveChannelSchema,
  sendMessageSchema,
  pingSchema,
]);

/**
 * Outgoing message (server to client)
 */
export interface OutgoingMessage {
  type: MessageType;
  timestamp: string;
  data?: unknown;
  channel?: string;
  error?: string;
}

/**
 * Create an outgoing message
 */
export function createOutgoingMessage(params: {
  type: MessageType;
  data?: unknown;
  channel?: string;
  error?: string;
}): OutgoingMessage {
  return {
    type: params.type,
    timestamp: new Date().toISOString(),
    ...(params.data !== undefined && { data: params.data }),
    ...(params.channel && { channel: params.channel }),
    ...(params.error && { error: params.error }),
  };
}

export type IncomingMessage = z.infer<typeof incomingMessageSchema>;
export type JoinChannelMessage = z.infer<typeof joinChannelSchema>;
export type LeaveChannelMessage = z.infer<typeof leaveChannelSchema>;
export type SendMessageMessage = z.infer<typeof sendMessageSchema>;
