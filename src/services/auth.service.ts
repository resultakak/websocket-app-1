import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import config from '../config';
import { User, JwtPayload } from '../types';
import logger from '../utils/logger';

// In-memory user store for demo (replace with database in production)
const users: Map<
  string,
  { id: string; username: string; password: string; role: 'user' | 'admin' }
> = new Map();

// Initialize with demo users
users.set('admin', {
  id: uuidv4(),
  username: 'admin',
  password: 'admin123', // In production, use bcrypt
  role: 'admin',
});

users.set('user1', {
  id: uuidv4(),
  username: 'user1',
  password: 'user123',
  role: 'user',
});

users.set('user2', {
  id: uuidv4(),
  username: 'user2',
  password: 'user123',
  role: 'user',
});

export class AuthService {
  private static instance: AuthService;

  public static getInstance(): AuthService {
    if (!AuthService.instance) {
      AuthService.instance = new AuthService();
    }
    return AuthService.instance;
  }

  public authenticate(username: string, password: string): User | null {
    const user = users.get(username);
    if (!user || user.password !== password) {
      return null;
    }

    return {
      id: user.id,
      username: user.username,
      role: user.role,
      channels: [],
    };
  }

  public generateToken(user: User): string {
    const payload: JwtPayload = {
      userId: user.id,
      username: user.username,
      role: user.role,
    };

    return jwt.sign(payload, config.JWT_SECRET, {
      expiresIn: config.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
    });
  }

  public generateRefreshToken(user: User): string {
    const payload: JwtPayload = {
      userId: user.id,
      username: user.username,
      role: user.role,
    };

    return jwt.sign(payload, config.JWT_SECRET, {
      expiresIn: config.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions['expiresIn'],
    });
  }

  public verifyToken(token: string): JwtPayload | null {
    try {
      const decoded = jwt.verify(token, config.JWT_SECRET) as JwtPayload;
      return decoded;
    } catch (error) {
      logger.debug('Token verification failed:', error);
      return null;
    }
  }

  public getUserFromToken(token: string): User | null {
    const payload = this.verifyToken(token);
    if (!payload) {
      return null;
    }

    return {
      id: payload.userId,
      username: payload.username,
      role: payload.role,
      channels: [],
    };
  }

  public validateAdminApiKey(apiKey: string): boolean {
    return apiKey === config.ADMIN_API_KEY;
  }

  public registerUser(
    username: string,
    password: string,
    role: 'user' | 'admin' = 'user'
  ): User | null {
    if (users.has(username)) {
      return null;
    }

    const id = uuidv4();
    users.set(username, { id, username, password, role });

    return {
      id,
      username,
      role,
      channels: [],
    };
  }

  public getUser(username: string): User | null {
    const user = users.get(username);
    if (!user) {
      return null;
    }

    return {
      id: user.id,
      username: user.username,
      role: user.role,
      channels: [],
    };
  }
}

export default AuthService;
