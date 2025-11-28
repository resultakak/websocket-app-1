import rateLimit from 'express-rate-limit';
import { config } from '../../../config';
import { createLogger } from '../../logging';

const logger = createLogger('RateLimiter');

/**
 * Create rate limiter for admin API endpoints
 */
export const adminRateLimiter = rateLimit({
  windowMs: config.RATE_LIMIT_WINDOW_MS,
  max: config.RATE_LIMIT_MAX_REQUESTS,
  message: {
    error: 'Too Many Requests',
    message: 'Too many requests, please try again later',
    statusCode: 429,
    timestamp: new Date().toISOString(),
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res, _next, options) => {
    logger.warn(
      { ip: req.ip, path: req.path },
      'Rate limit exceeded'
    );
    res.status(options.statusCode).json(options.message);
  },
});

/**
 * Create a more restrictive rate limiter for auth endpoints
 */
export const authRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10, // 10 requests per minute
  message: {
    error: 'Too Many Requests',
    message: 'Too many authentication attempts, please try again later',
    statusCode: 429,
    timestamp: new Date().toISOString(),
  },
  standardHeaders: true,
  legacyHeaders: false,
});
