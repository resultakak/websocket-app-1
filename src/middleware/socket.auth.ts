import { Socket } from 'socket.io';
import { AuthService } from '../services/auth.service';
import logger from '../utils/logger';
import { User } from '../types';

export interface AuthenticatedSocket extends Socket {
  user: User;
}

export const socketAuthMiddleware = (socket: Socket, next: (err?: Error) => void): void => {
  const authService = AuthService.getInstance();
  const token = socket.handshake.auth.token || socket.handshake.query.token;

  if (!token || typeof token !== 'string') {
    logger.warn(`Authentication failed: No token provided for socket ${socket.id}`);
    return next(new Error('Authentication error: No token provided'));
  }

  const user = authService.getUserFromToken(token);
  if (!user) {
    logger.warn(`Authentication failed: Invalid token for socket ${socket.id}`);
    return next(new Error('Authentication error: Invalid token'));
  }

  (socket as AuthenticatedSocket).user = user;
  logger.info(`User ${user.username} authenticated via WebSocket`);
  next();
};

export default socketAuthMiddleware;
