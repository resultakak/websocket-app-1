import jwt, { JwtPayload, Algorithm, SignOptions, VerifyOptions } from 'jsonwebtoken';
import { config } from '../../config';
import { createLogger } from '../../infrastructure/logging';

const logger = createLogger('JwtService');

/**
 * JWT payload structure for authenticated users
 */
export interface UserPayload {
  userId: string;
  roles: string[];
  email?: string;
  exp?: number;
  iat?: number;
}

/**
 * Result of JWT verification
 */
export interface JwtVerificationResult {
  valid: boolean;
  payload?: UserPayload;
  error?: string;
}

/**
 * Service for handling JWT operations
 */
export class JwtService {
  private readonly secret: string | Buffer;
  private readonly algorithm: Algorithm;

  constructor() {
    this.algorithm = config.JWT_ALGORITHM as Algorithm;

    if (this.algorithm === 'RS256') {
      // For RS256, we use the public key for verification
      const publicKey = config.JWT_PUBLIC_KEY;
      if (!publicKey) {
        throw new Error('JWT_PUBLIC_KEY is required for RS256 algorithm');
      }
      // Support base64 encoded keys or raw PEM
      this.secret = publicKey.includes('BEGIN')
        ? publicKey
        : Buffer.from(publicKey, 'base64').toString('utf-8');
    } else {
      // For HS256, use the secret
      const secret = config.JWT_SECRET;
      if (!secret) {
        throw new Error('JWT_SECRET is required for HS256 algorithm');
      }
      this.secret = secret;
    }
  }

  /**
   * Verify a JWT token and extract the payload
   */
  verify(token: string): JwtVerificationResult {
    try {
      const options: VerifyOptions = {
        algorithms: [this.algorithm],
      };

      const decoded = jwt.verify(token, this.secret, options) as JwtPayload;

      // Validate required fields
      if (!decoded.userId || !decoded.roles) {
        return {
          valid: false,
          error: 'Invalid token payload: missing userId or roles',
        };
      }

      const payload: UserPayload = {
        userId: decoded.userId as string,
        roles: decoded.roles as string[],
        email: decoded.email as string | undefined,
        exp: decoded.exp,
        iat: decoded.iat,
      };

      return { valid: true, payload };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      logger.warn({ error: message }, 'JWT verification failed');
      return { valid: false, error: message };
    }
  }

  /**
   * Generate a JWT token (for testing purposes)
   */
  sign(payload: Omit<UserPayload, 'exp' | 'iat'>): string {
    if (this.algorithm === 'RS256') {
      throw new Error('Cannot sign tokens with RS256 without private key');
    }

    // Use expiresIn as number of seconds or string format like '1h'
    const expiresIn = config.JWT_EXPIRATION;

    return jwt.sign(payload, this.secret, {
      algorithm: this.algorithm,
      expiresIn,
    } as SignOptions);
  }

  /**
   * Check if a user has a specific role
   */
  hasRole(payload: UserPayload, role: string): boolean {
    return payload.roles.includes(role);
  }

  /**
   * Check if a user has any of the specified roles
   */
  hasAnyRole(payload: UserPayload, roles: string[]): boolean {
    return roles.some((role) => payload.roles.includes(role));
  }
}

// Export singleton instance
export const jwtService = new JwtService();
