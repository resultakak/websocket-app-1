import request from 'supertest';
import express from 'express';
import { createHealthRouter } from '../../infrastructure/http/controllers/healthController';
import { createAuthRouter } from '../../infrastructure/http/controllers/authController';
import { errorHandler, notFoundHandler } from '../../infrastructure/http/middlewares';

// Set up test environment
process.env.JWT_SECRET = 'test-secret-key-for-testing-purposes-only';
process.env.JWT_ALGORITHM = 'HS256';
process.env.LOG_LEVEL = 'error';

describe('HTTP API', () => {
  let app: express.Application;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.use('/', createHealthRouter());
    app.use('/auth', createAuthRouter());
    app.use(notFoundHandler);
    app.use(errorHandler);
  });

  describe('Health endpoints', () => {
    it('GET /health should return ok', async () => {
      const response = await request(app).get('/health');

      expect(response.status).toBe(200);
      expect(response.body.status).toBe('ok');
      expect(response.body.timestamp).toBeDefined();
    });

    it('GET /ready should return not ready when Redis is not connected', async () => {
      const response = await request(app).get('/ready');

      // Redis is not connected in tests, so it should return 503
      expect(response.status).toBe(503);
      expect(response.body.status).toBe('not ready');
    });
  });

  describe('Auth endpoints', () => {
    it('POST /auth/token should generate a valid JWT token', async () => {
      const response = await request(app)
        .post('/auth/token')
        .send({
          userId: 'test-user',
          roles: ['ROLE_USER'],
          email: 'test@example.com',
        });

      expect(response.status).toBe(200);
      expect(response.body.token).toBeDefined();
      expect(response.body.userId).toBe('test-user');
      expect(response.body.roles).toEqual(['ROLE_USER']);
    });

    it('POST /auth/token should reject invalid request', async () => {
      const response = await request(app)
        .post('/auth/token')
        .send({
          userId: 'test-user',
          // Missing roles
        });

      expect(response.status).toBe(400);
    });

    it('POST /auth/token should reject empty roles', async () => {
      const response = await request(app)
        .post('/auth/token')
        .send({
          userId: 'test-user',
          roles: [],
        });

      expect(response.status).toBe(400);
    });
  });

  describe('404 handling', () => {
    it('should return 404 for unknown routes', async () => {
      const response = await request(app).get('/unknown-route');

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Not Found');
    });
  });
});
