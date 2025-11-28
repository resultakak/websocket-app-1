import { JwtService } from '../../domain/services/JwtService';

// Set up test environment before importing
process.env.JWT_SECRET = 'test-secret-key-for-testing-purposes-only';
process.env.JWT_ALGORITHM = 'HS256';

describe('JwtService', () => {
  let jwtService: JwtService;

  beforeEach(() => {
    jwtService = new JwtService();
  });

  describe('sign and verify', () => {
    it('should sign and verify a valid token', () => {
      const payload = {
        userId: 'user-123',
        roles: ['ROLE_USER'],
        email: 'test@example.com',
      };

      const token = jwtService.sign(payload);
      expect(typeof token).toBe('string');
      expect(token.split('.').length).toBe(3);

      const result = jwtService.verify(token);
      expect(result.valid).toBe(true);
      expect(result.payload).toBeDefined();
      expect(result.payload?.userId).toBe('user-123');
      expect(result.payload?.roles).toEqual(['ROLE_USER']);
      expect(result.payload?.email).toBe('test@example.com');
    });

    it('should reject an invalid token', () => {
      const result = jwtService.verify('invalid-token');
      expect(result.valid).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('should reject a token with missing userId', () => {
      // Create a token manually without userId
      const invalidPayload = { roles: ['ROLE_USER'] };
      const jwt = require('jsonwebtoken');
      const token = jwt.sign(invalidPayload, process.env.JWT_SECRET);

      const result = jwtService.verify(token);
      expect(result.valid).toBe(false);
      expect(result.error).toContain('missing userId or roles');
    });

    it('should reject a token with missing roles', () => {
      const jwt = require('jsonwebtoken');
      const token = jwt.sign({ userId: 'user-123' }, process.env.JWT_SECRET);

      const result = jwtService.verify(token);
      expect(result.valid).toBe(false);
      expect(result.error).toContain('missing userId or roles');
    });
  });

  describe('hasRole', () => {
    it('should return true if user has the role', () => {
      const payload = {
        userId: 'user-123',
        roles: ['ROLE_USER', 'ROLE_ADMIN'],
      };

      expect(jwtService.hasRole(payload, 'ROLE_ADMIN')).toBe(true);
      expect(jwtService.hasRole(payload, 'ROLE_USER')).toBe(true);
    });

    it('should return false if user does not have the role', () => {
      const payload = {
        userId: 'user-123',
        roles: ['ROLE_USER'],
      };

      expect(jwtService.hasRole(payload, 'ROLE_ADMIN')).toBe(false);
    });
  });

  describe('hasAnyRole', () => {
    it('should return true if user has any of the roles', () => {
      const payload = {
        userId: 'user-123',
        roles: ['ROLE_USER'],
      };

      expect(jwtService.hasAnyRole(payload, ['ROLE_ADMIN', 'ROLE_USER'])).toBe(true);
    });

    it('should return false if user has none of the roles', () => {
      const payload = {
        userId: 'user-123',
        roles: ['ROLE_USER'],
      };

      expect(jwtService.hasAnyRole(payload, ['ROLE_ADMIN', 'ROLE_SERVICE'])).toBe(false);
    });
  });
});
