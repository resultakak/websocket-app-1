import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { jwtService } from '../../../domain/services/JwtService';
import { validateBody } from '../middlewares/validation';
import { authRateLimiter } from '../middlewares/rateLimiter';
import { createLogger } from '../../logging';

const logger = createLogger('AuthController');

/**
 * Login request schema (for testing purposes)
 */
const loginSchema = z.object({
  userId: z.string().min(1).max(100),
  roles: z.array(z.string()).min(1),
  email: z.string().email().optional(),
});

type LoginRequest = z.infer<typeof loginSchema>;

/**
 * Create auth router
 * NOTE: This is for testing purposes only. In production, JWT tokens should be
 * issued by a dedicated authentication service.
 */
export function createAuthRouter(): Router {
  const router = Router();

  /**
   * POST /auth/token
   * Generate a test JWT token
   */
  router.post(
    '/token',
    authRateLimiter,
    validateBody(loginSchema),
    (req: Request, res: Response): void => {
      try {
        const { userId, roles, email } = req.body as LoginRequest;

        const token = jwtService.sign({ userId, roles, email });

        logger.info({ userId, roles }, 'Test token generated');

        res.json({
          token,
          userId,
          roles,
          expiresIn: '1h',
        });
      } catch (error) {
        logger.error({ error }, 'Failed to generate token');
        res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to generate token',
        });
      }
    }
  );

  return router;
}
