import { Request, Response, NextFunction } from 'express';
import { AuthService } from '../services/auth.service';
import logger from '../utils/logger';
import { User } from '../types';

export interface AuthenticatedRequest extends Request {
  user?: User;
}

export const jwtAuthMiddleware = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void => {
  const authService = AuthService.getInstance();
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ success: false, error: 'No token provided' });
    return;
  }

  const token = authHeader.substring(7);
  const user = authService.getUserFromToken(token);

  if (!user) {
    res.status(401).json({ success: false, error: 'Invalid token' });
    return;
  }

  req.user = user;
  next();
};

export const adminApiKeyMiddleware = (req: Request, res: Response, next: NextFunction): void => {
  const authService = AuthService.getInstance();
  const apiKey = req.headers['x-api-key'] as string;

  if (!apiKey) {
    res.status(401).json({ success: false, error: 'No API key provided' });
    return;
  }

  if (!authService.validateAdminApiKey(apiKey)) {
    logger.warn(`Invalid admin API key attempt from ${req.ip}`);
    res.status(403).json({ success: false, error: 'Invalid API key' });
    return;
  }

  next();
};

export const requireAdmin = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void => {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ success: false, error: 'Admin access required' });
    return;
  }
  next();
};

export default { jwtAuthMiddleware, adminApiKeyMiddleware, requireAdmin };
