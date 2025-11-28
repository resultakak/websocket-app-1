import { Request, Response, NextFunction } from 'express';
import { createLogger } from '../../logging';

const logger = createLogger('ErrorHandler');

/**
 * Standard error response structure
 */
export interface ErrorResponse {
  error: string;
  message: string;
  statusCode: number;
  timestamp: string;
  path?: string;
  requestId?: string;
}

/**
 * Application error class
 */
export class AppError extends Error {
  constructor(
    public statusCode: number,
    public message: string,
    public isOperational = true
  ) {
    super(message);
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

/**
 * Create common HTTP errors
 */
export const HttpErrors = {
  badRequest: (message: string): AppError => new AppError(400, message),
  unauthorized: (message = 'Unauthorized'): AppError => new AppError(401, message),
  forbidden: (message = 'Forbidden'): AppError => new AppError(403, message),
  notFound: (message = 'Not found'): AppError => new AppError(404, message),
  conflict: (message: string): AppError => new AppError(409, message),
  tooManyRequests: (message = 'Too many requests'): AppError => new AppError(429, message),
  internal: (message = 'Internal server error'): AppError => new AppError(500, message),
};

/**
 * Global error handling middleware
 */
export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  // Determine status code and message
  let statusCode = 500;
  let message = 'Internal server error';
  let isOperational = false;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
    isOperational = err.isOperational;
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
    message = err.message;
    isOperational = true;
  } else if (err.name === 'SyntaxError' && 'body' in err) {
    statusCode = 400;
    message = 'Invalid JSON';
    isOperational = true;
  }

  // Log error
  if (isOperational) {
    logger.warn({ err, path: req.path, method: req.method }, 'Operational error');
  } else {
    logger.error({ err, path: req.path, method: req.method }, 'Unexpected error');
  }

  // Send error response
  const errorResponse: ErrorResponse = {
    error: statusCode >= 500 ? 'Internal Server Error' : err.name || 'Error',
    message: statusCode >= 500 && process.env.NODE_ENV === 'production'
      ? 'An unexpected error occurred'
      : message,
    statusCode,
    timestamp: new Date().toISOString(),
    path: req.path,
  };

  res.status(statusCode).json(errorResponse);
}

/**
 * Not found handler
 */
export function notFoundHandler(req: Request, res: Response): void {
  const errorResponse: ErrorResponse = {
    error: 'Not Found',
    message: `Cannot ${req.method} ${req.path}`,
    statusCode: 404,
    timestamp: new Date().toISOString(),
    path: req.path,
  };

  res.status(404).json(errorResponse);
}
