import { Router, Request, Response } from 'express';
import { AuthService } from '../services/auth.service';
import { loginSchema } from '../utils/validators';
import logger from '../utils/logger';

const router = Router();
const authService = AuthService.getInstance();

/**
 * @route POST /api/auth/login
 * @desc Authenticate user and return JWT token
 */
router.post('/login', (req: Request, res: Response): void => {
  try {
    const result = loginSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({
        success: false,
        error: 'Invalid credentials format',
        details: result.error.format(),
      });
      return;
    }

    const { username, password } = result.data;
    const user = authService.authenticate(username, password);

    if (!user) {
      logger.warn(`Failed login attempt for user: ${username}`);
      res.status(401).json({
        success: false,
        error: 'Invalid username or password',
      });
      return;
    }

    const token = authService.generateToken(user);
    const refreshToken = authService.generateRefreshToken(user);

    logger.info(`User ${username} logged in successfully`);

    res.json({
      success: true,
      data: {
        token,
        refreshToken,
        user: {
          id: user.id,
          username: user.username,
          role: user.role,
        },
      },
    });
  } catch (error) {
    logger.error('Login error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
});

/**
 * @route POST /api/auth/refresh
 * @desc Refresh JWT token
 */
router.post('/refresh', (req: Request, res: Response): void => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      res.status(400).json({
        success: false,
        error: 'Refresh token required',
      });
      return;
    }

    const user = authService.getUserFromToken(refreshToken);
    if (!user) {
      res.status(401).json({
        success: false,
        error: 'Invalid refresh token',
      });
      return;
    }

    const newToken = authService.generateToken(user);
    const newRefreshToken = authService.generateRefreshToken(user);

    res.json({
      success: true,
      data: {
        token: newToken,
        refreshToken: newRefreshToken,
      },
    });
  } catch (error) {
    logger.error('Token refresh error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
});

/**
 * @route POST /api/auth/register
 * @desc Register a new user
 */
router.post('/register', (req: Request, res: Response): void => {
  try {
    const result = loginSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({
        success: false,
        error: 'Invalid registration data',
        details: result.error.format(),
      });
      return;
    }

    const { username, password } = result.data;
    const user = authService.registerUser(username, password);

    if (!user) {
      res.status(409).json({
        success: false,
        error: 'Username already exists',
      });
      return;
    }

    const token = authService.generateToken(user);
    const refreshToken = authService.generateRefreshToken(user);

    logger.info(`New user registered: ${username}`);

    res.status(201).json({
      success: true,
      data: {
        token,
        refreshToken,
        user: {
          id: user.id,
          username: user.username,
          role: user.role,
        },
      },
    });
  } catch (error) {
    logger.error('Registration error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
});

export default router;
