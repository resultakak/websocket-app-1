import { Request, Response, NextFunction } from 'express';
import { jwtService, UserPayload } from '../../../domain/services/JwtService';
import { createLogger } from '../../logging';

const logger = createLogger('AuthMiddleware');

// Extend Express Request type to include user
declare global {
  namespace Express {
    interface Request {
      user?: UserPayload;
    }
  }
}

/**
 * Extract JWT token from request
 */
function extractToken(req: Request): string | null {
  // Check Authorization header
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7);
  }

  // Check query parameter
  const queryToken = req.query.token;
  if (typeof queryToken === 'string') {
    return queryToken;
  }

  return null;
}

/**
 * Middleware to authenticate JWT tokens
 */
export function authenticateJwt(req: Request, res: Response, next: NextFunction): void {
  const token = extractToken(req);

  if (!token) {
    res.status(401).json({
      error: 'Unauthorized',
      message: 'No token provided',
    });
    return;
  }

  const result = jwtService.verify(token);

  if (!result.valid || !result.payload) {
    logger.warn({ error: result.error }, 'JWT authentication failed');
    res.status(401).json({
      error: 'Unauthorized',
      message: result.error || 'Invalid token',
    });
    return;
  }

  req.user = result.payload;
  next();
}

/**
 * Middleware to require specific roles
 */
export function requireRoles(...roles: string[]): (req: Request, res: Response, next: NextFunction) => void {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required',
      });
      return;
    }

    const hasRole = jwtService.hasAnyRole(req.user, roles);

    if (!hasRole) {
      logger.warn(
        { userId: req.user.userId, requiredRoles: roles, userRoles: req.user.roles },
        'Access denied: insufficient roles'
      );
      res.status(403).json({
        error: 'Forbidden',
        message: 'Insufficient permissions',
      });
      return;
    }

    next();
  };
}

/**
 * Middleware to require admin role
 */
export const requireAdmin = requireRoles('ROLE_ADMIN', 'ROLE_SERVICE');
