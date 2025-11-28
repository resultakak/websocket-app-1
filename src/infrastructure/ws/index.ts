import { WebSocketServer, WebSocket, RawData } from 'ws';
import { Server } from 'http';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../../config';
import { createLogger } from '../logging';
import { jwtService } from '../../domain/services/JwtService';
import { connectionManager } from '../../domain/services/ConnectionManager';
import { redisManager, RedisPubSubMessage } from '../redis';
import { setSendFunction } from '../http/controllers/adminController';
import {
  MessageType,
  incomingMessageSchema,
  createOutgoingMessage,
  IncomingMessage,
} from '../../domain/value-objects/Message';
import { getUserChannelName } from '../../domain/entities/Channel';
import { IncomingMessage as HttpIncomingMessage } from 'http';

const logger = createLogger('WebSocketGateway');

// Store WebSocket connections by connection ID
const wsConnections: Map<string, WebSocket> = new Map();

/**
 * Extract JWT token from WebSocket upgrade request
 */
function extractToken(request: HttpIncomingMessage): string | null {
  const url = new URL(request.url || '', `http://${request.headers.host}`);

  // Check query parameter
  const queryToken = url.searchParams.get('token');
  if (queryToken) {
    return queryToken;
  }

  // Check Authorization header
  const authHeader = request.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7);
  }

  // Check Sec-WebSocket-Protocol header (alternative method)
  const protocols = request.headers['sec-websocket-protocol'];
  if (protocols && typeof protocols === 'string') {
    // Format: "auth, <token>"
    const parts = protocols.split(',').map((p) => p.trim());
    if (parts.length >= 2 && parts[0] === 'auth') {
      return parts[1];
    }
  }

  return null;
}

/**
 * Send message to a specific connection
 */
function sendToConnection(connectionId: string, data: string): void {
  const ws = wsConnections.get(connectionId);
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(data);
  }
}

/**
 * Handle incoming WebSocket message
 */
function handleMessage(connectionId: string, data: RawData): void {
  const connection = connectionManager.getConnection(connectionId);
  if (!connection) return;

  try {
    const rawMessage = JSON.parse(data.toString());
    const parseResult = incomingMessageSchema.safeParse(rawMessage);

    if (!parseResult.success) {
      const errorMessage = createOutgoingMessage({
        type: MessageType.ERROR,
        error: 'Invalid message format',
      });
      sendToConnection(connectionId, JSON.stringify(errorMessage));
      return;
    }

    const message: IncomingMessage = parseResult.data;

    switch (message.type) {
      case MessageType.JOIN_CHANNEL:
        handleJoinChannel(connectionId, message.channel);
        break;

      case MessageType.LEAVE_CHANNEL:
        handleLeaveChannel(connectionId, message.channel);
        break;

      case MessageType.SEND_MESSAGE:
        handleSendMessage(connectionId, message.channel, message.content);
        break;

      case MessageType.PING:
        handlePing(connectionId);
        break;
    }
  } catch (error) {
    logger.error({ error, connectionId }, 'Error handling message');
    const errorMessage = createOutgoingMessage({
      type: MessageType.ERROR,
      error: 'Failed to process message',
    });
    sendToConnection(connectionId, JSON.stringify(errorMessage));
  }
}

/**
 * Handle join channel request
 */
function handleJoinChannel(connectionId: string, channelName: string): void {
  const connection = connectionManager.getConnection(connectionId);
  if (!connection) return;

  // Prevent joining other users' private channels
  if (channelName.startsWith('channel:user:')) {
    const targetUserId = channelName.replace('channel:user:', '');
    if (targetUserId !== connection.userId) {
      const errorMessage = createOutgoingMessage({
        type: MessageType.ERROR,
        error: 'Cannot join other users\' private channel',
      });
      sendToConnection(connectionId, JSON.stringify(errorMessage));
      return;
    }
  }

  const success = connectionManager.joinChannel(connectionId, channelName);

  if (success) {
    const response = createOutgoingMessage({
      type: MessageType.CHANNEL_JOINED,
      channel: channelName,
    });
    sendToConnection(connectionId, JSON.stringify(response));

    logger.debug(
      { connectionId, channel: channelName, userId: connection.userId },
      'User joined channel'
    );
  }
}

/**
 * Handle leave channel request
 */
function handleLeaveChannel(connectionId: string, channelName: string): void {
  const connection = connectionManager.getConnection(connectionId);
  if (!connection) return;

  // Don't allow leaving own private channel
  const userChannel = getUserChannelName(connection.userId);
  if (channelName === userChannel) {
    const errorMessage = createOutgoingMessage({
      type: MessageType.ERROR,
      error: 'Cannot leave your own private channel',
    });
    sendToConnection(connectionId, JSON.stringify(errorMessage));
    return;
  }

  const success = connectionManager.leaveChannel(connectionId, channelName);

  if (success) {
    const response = createOutgoingMessage({
      type: MessageType.CHANNEL_LEFT,
      channel: channelName,
    });
    sendToConnection(connectionId, JSON.stringify(response));

    logger.debug(
      { connectionId, channel: channelName, userId: connection.userId },
      'User left channel'
    );
  }
}

/**
 * Handle send message request (client to server)
 */
async function handleSendMessage(
  connectionId: string,
  channelName: string | undefined,
  content: unknown
): Promise<void> {
  const connection = connectionManager.getConnection(connectionId);
  if (!connection) return;

  // If channel is specified, broadcast to that channel
  if (channelName) {
    // Verify user is in the channel
    if (!connection.channels.has(channelName)) {
      const errorMessage = createOutgoingMessage({
        type: MessageType.ERROR,
        error: 'Not a member of this channel',
      });
      sendToConnection(connectionId, JSON.stringify(errorMessage));
      return;
    }

    const message = createOutgoingMessage({
      type: MessageType.MESSAGE,
      channel: channelName,
      data: {
        from: connection.userId,
        content,
      },
    });

    const messageStr = JSON.stringify(message);

    // Send to local connections in the channel
    const channelConnections = connectionManager.getChannelConnectionIds(channelName);
    channelConnections.forEach((connId) => sendToConnection(connId, messageStr));

    // Publish to Redis for other instances
    await redisManager.publishToChannel(channelName, {
      from: connection.userId,
      content,
    });

    logger.debug(
      { connectionId, channel: channelName, userId: connection.userId },
      'Message sent to channel'
    );
  }
}

/**
 * Handle ping request
 */
function handlePing(connectionId: string): void {
  const response = createOutgoingMessage({ type: MessageType.PONG });
  sendToConnection(connectionId, JSON.stringify(response));
}

/**
 * Handle Redis pub/sub message
 */
function handleRedisPubSubMessage(message: RedisPubSubMessage): void {
  const outgoingMessage = createOutgoingMessage({
    type: MessageType.MESSAGE,
    channel: message.channel,
    data: message.data,
  });

  const messageStr = JSON.stringify(outgoingMessage);

  switch (message.type) {
    case 'broadcast':
      // Send to all local connections
      connectionManager.getAllConnectionIds().forEach((connId) => {
        sendToConnection(connId, messageStr);
      });
      break;

    case 'channel':
      if (message.channel) {
        // Send to local connections in the channel
        connectionManager.getChannelConnectionIds(message.channel).forEach((connId) => {
          sendToConnection(connId, messageStr);
        });
      }
      break;

    case 'user':
      if (message.userId) {
        // Send to user's local connections
        connectionManager.getUserConnectionIds(message.userId).forEach((connId) => {
          sendToConnection(connId, messageStr);
        });
      }
      break;
  }
}

/**
 * Initialize WebSocket gateway
 */
export function initializeWebSocketGateway(server: Server): WebSocketServer {
  const wss = new WebSocketServer({
    server,
    path: config.WS_PATH,
    verifyClient: (info, callback) => {
      const token = extractToken(info.req);

      if (!token) {
        logger.warn({ ip: info.req.socket.remoteAddress }, 'WebSocket connection rejected: no token');
        callback(false, 401, 'Unauthorized');
        return;
      }

      const result = jwtService.verify(token);

      if (!result.valid || !result.payload) {
        logger.warn(
          { ip: info.req.socket.remoteAddress, error: result.error },
          'WebSocket connection rejected: invalid token'
        );
        callback(false, 401, 'Unauthorized');
        return;
      }

      // Store user info in request for later use
      (info.req as HttpIncomingMessage & { user?: typeof result.payload }).user = result.payload;
      callback(true);
    },
  });

  // Set up the send function for admin controller
  setSendFunction(sendToConnection);

  // Set up Redis pub/sub handler
  redisManager.onMessage(handleRedisPubSubMessage);

  wss.on('connection', (ws: WebSocket, request: HttpIncomingMessage) => {
    const user = (request as HttpIncomingMessage & { user?: { userId: string; roles: string[] } }).user;

    if (!user) {
      ws.close(1008, 'Authentication required');
      return;
    }

    const connectionId = uuidv4();

    // Store WebSocket connection
    wsConnections.set(connectionId, ws);

    // Register connection in manager
    const connection = connectionManager.addConnection({
      connectionId,
      userId: user.userId,
      roles: user.roles,
    });

    // Register in Redis
    redisManager.registerConnection(connectionId, user.userId).catch((error) => {
      logger.error({ error, connectionId }, 'Failed to register connection in Redis');
    });

    // Send connected message
    const connectedMessage = createOutgoingMessage({
      type: MessageType.CONNECTED,
      data: {
        connectionId,
        userId: user.userId,
        channels: Array.from(connection.channels),
      },
    });
    ws.send(JSON.stringify(connectedMessage));

    logger.info(
      { connectionId, userId: user.userId },
      'WebSocket client connected'
    );

    // Handle incoming messages
    ws.on('message', (data: RawData) => {
      handleMessage(connectionId, data);
    });

    // Handle close
    ws.on('close', () => {
      wsConnections.delete(connectionId);
      connectionManager.removeConnection(connectionId);

      redisManager.unregisterConnection(connectionId).catch((error) => {
        logger.error({ error, connectionId }, 'Failed to unregister connection from Redis');
      });

      logger.info({ connectionId, userId: user.userId }, 'WebSocket client disconnected');
    });

    // Handle errors
    ws.on('error', (error) => {
      logger.error({ error, connectionId }, 'WebSocket error');
    });

    // Set up heartbeat
    ws.on('pong', () => {
      // Client is alive
    });
  });

  // Heartbeat interval
  const heartbeatInterval = setInterval(() => {
    wss.clients.forEach((ws) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.ping();
      }
    });
  }, 30000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  logger.info({ path: config.WS_PATH }, 'WebSocket gateway initialized');

  return wss;
}
