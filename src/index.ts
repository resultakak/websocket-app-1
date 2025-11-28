import express, { Express, Request, Response, NextFunction } from 'express';
import { createServer, Server as HttpServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'path';

import config from './config';
import logger from './utils/logger';
import { RedisService } from './services/redis.service';
import { SocketService } from './services/socket.service';
import { socketAuthMiddleware } from './middleware/socket.auth';

import authRoutes from './routes/auth.routes';
import adminRoutes from './routes/admin.routes';
import healthRoutes from './routes/health.routes';

class Application {
  private app: Express;
  private server: HttpServer;
  private io: SocketIOServer;
  private socketService: SocketService;

  constructor() {
    this.app = express();
    this.server = createServer(this.app);
    this.io = new SocketIOServer(this.server, {
      cors: {
        origin: config.CORS_ORIGINS.split(','),
        methods: ['GET', 'POST'],
        credentials: true,
      },
      pingInterval: config.WS_PING_INTERVAL,
      pingTimeout: config.WS_PING_TIMEOUT,
      transports: ['websocket', 'polling'],
    });
    this.socketService = SocketService.getInstance();

    this.setupMiddleware();
    this.setupRoutes();
    this.setupErrorHandling();
  }

  private setupMiddleware(): void {
    // Security middleware
    this.app.use(
      helmet({
        contentSecurityPolicy: {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", "'unsafe-inline'", 'cdn.socket.io'],
            styleSrc: ["'self'", "'unsafe-inline'"],
            connectSrc: ["'self'", 'ws:', 'wss:'],
          },
        },
      })
    );

    // CORS
    this.app.use(
      cors({
        origin: config.CORS_ORIGINS.split(','),
        credentials: true,
      })
    );

    // Rate limiting
    const limiter = rateLimit({
      windowMs: config.RATE_LIMIT_WINDOW_MS,
      max: config.RATE_LIMIT_MAX_REQUESTS,
      standardHeaders: true,
      legacyHeaders: false,
      message: { success: false, error: 'Too many requests, please try again later' },
    });
    this.app.use('/api', limiter);

    // Body parsing
    this.app.use(express.json({ limit: '10kb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '10kb' }));

    // Static files for frontend
    this.app.use(express.static(path.join(__dirname, '../public')));

    // Request logging
    this.app.use((req: Request, _res: Response, next: NextFunction) => {
      logger.debug(`${req.method} ${req.path}`);
      next();
    });
  }

  private setupRoutes(): void {
    // API routes
    this.app.use('/api/auth', authRoutes);
    this.app.use('/api/admin', adminRoutes);
    this.app.use('/api/health', healthRoutes);

    // Serve frontend
    this.app.get('/', (_req: Request, res: Response) => {
      res.sendFile(path.join(__dirname, '../public/index.html'));
    });

    // 404 handler
    this.app.use((_req: Request, res: Response) => {
      res.status(404).json({ success: false, error: 'Not found' });
    });
  }

  private setupErrorHandling(): void {
    // Global error handler
    this.app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
      logger.error('Unhandled error:', err);
      res.status(500).json({
        success: false,
        error: config.NODE_ENV === 'production' ? 'Internal server error' : err.message,
      });
    });

    // Process error handlers
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception:', error);
      process.exit(1);
    });

    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
    });
  }

  public async start(): Promise<void> {
    try {
      // Initialize Redis
      RedisService.getInstance();
      logger.info('Redis service initialized');

      // Setup Socket.IO authentication
      this.io.use(socketAuthMiddleware);

      // Initialize Socket service
      await this.socketService.initialize(this.io);
      logger.info('Socket.IO service initialized');

      // Start HTTP server
      this.server.listen(config.PORT, config.HOST, () => {
        logger.info(`🚀 Server running on http://${config.HOST}:${config.PORT}`);
        logger.info(`📡 WebSocket server ready`);
        logger.info(`🌍 Environment: ${config.NODE_ENV}`);
      });

      // Graceful shutdown
      const shutdown = async (): Promise<void> => {
        logger.info('Shutting down gracefully...');

        this.io.close();
        await RedisService.getInstance().cleanup();

        this.server.close(() => {
          logger.info('Server closed');
          process.exit(0);
        });

        // Force close after 10 seconds
        setTimeout(() => {
          logger.error('Could not close connections in time, forcefully shutting down');
          process.exit(1);
        }, 10000);
      };

      process.on('SIGTERM', shutdown);
      process.on('SIGINT', shutdown);
    } catch (error) {
      logger.error('Failed to start server:', error);
      process.exit(1);
    }
  }
}

const app = new Application();
app.start();

export default app;
