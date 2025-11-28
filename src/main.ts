import express from 'express';
import { createServer } from 'http';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config';
import { logger } from './infrastructure/logging';
import { redisManager } from './infrastructure/redis';
import { initializeWebSocketGateway } from './infrastructure/ws';
import {
  createAdminRouter,
  createHealthRouter,
  createAuthRouter,
} from './infrastructure/http/controllers';
import {
  errorHandler,
  notFoundHandler,
} from './infrastructure/http/middlewares';

// Create Express app
const app = express();

// Create HTTP server
const server = createServer(app);

// Security middleware - CSP always enabled with environment-appropriate settings
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", config.NODE_ENV === 'development' ? "'unsafe-inline'" : ''],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'", 'ws:', 'wss:'],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"],
    },
  },
}));

// CORS configuration
app.use(cors({
  origin: config.CORS_ORIGIN === '*' ? true : config.CORS_ORIGIN.split(','),
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
}));

// Body parsing
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// Routes
app.use('/', createHealthRouter());
app.use('/auth', createAuthRouter());
app.use('/admin', createAdminRouter());

// Error handling
app.use(notFoundHandler);
app.use(errorHandler);

// Graceful shutdown handler
let isShuttingDown = false;

async function gracefulShutdown(signal: string): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info({ signal }, 'Received shutdown signal, starting graceful shutdown');

  // Stop accepting new connections
  server.close(() => {
    logger.info('HTTP server closed');
  });

  // Disconnect from Redis
  await redisManager.disconnect();

  logger.info('Graceful shutdown complete');
  process.exit(0);
}

// Register shutdown handlers
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  logger.fatal({ error }, 'Uncaught exception');
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  logger.fatal({ reason }, 'Unhandled rejection');
  process.exit(1);
});

// Start server
async function start(): Promise<void> {
  try {
    // Connect to Redis
    logger.info('Connecting to Redis...');
    await redisManager.connect();
    logger.info('Redis connected');

    // Initialize WebSocket gateway
    initializeWebSocketGateway(server);

    // Start HTTP server
    server.listen(config.PORT, () => {
      logger.info(
        {
          port: config.PORT,
          wsPath: config.WS_PATH,
          nodeEnv: config.NODE_ENV,
        },
        'Server started'
      );
    });
  } catch (error) {
    logger.fatal({ error }, 'Failed to start server');
    process.exit(1);
  }
}

start();

export { app, server };
