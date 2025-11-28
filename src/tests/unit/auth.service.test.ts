import { AuthService } from '../../services/auth.service';

describe('AuthService', () => {
  let authService: AuthService;

  beforeEach(() => {
    authService = AuthService.getInstance();
  });

  describe('authenticate', () => {
    it('should return user for valid credentials', () => {
      const user = authService.authenticate('admin', 'admin123');
      expect(user).not.toBeNull();
      expect(user?.username).toBe('admin');
      expect(user?.role).toBe('admin');
    });

    it('should return null for invalid credentials', () => {
      const user = authService.authenticate('admin', 'wrongpassword');
      expect(user).toBeNull();
    });

    it('should return null for non-existent user', () => {
      const user = authService.authenticate('nonexistent', 'password');
      expect(user).toBeNull();
    });
  });

  describe('generateToken', () => {
    it('should generate a valid JWT token', () => {
      const user = authService.authenticate('admin', 'admin123');
      expect(user).not.toBeNull();
      
      const token = authService.generateToken(user!);
      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      expect(token.split('.').length).toBe(3); // JWT format
    });
  });

  describe('verifyToken', () => {
    it('should verify a valid token', () => {
      const user = authService.authenticate('admin', 'admin123');
      const token = authService.generateToken(user!);
      
      const payload = authService.verifyToken(token);
      expect(payload).not.toBeNull();
      expect(payload?.username).toBe('admin');
      expect(payload?.role).toBe('admin');
    });

    it('should return null for invalid token', () => {
      const payload = authService.verifyToken('invalid-token');
      expect(payload).toBeNull();
    });
  });

  describe('getUserFromToken', () => {
    it('should return user from valid token', () => {
      const originalUser = authService.authenticate('admin', 'admin123');
      const token = authService.generateToken(originalUser!);
      
      const user = authService.getUserFromToken(token);
      expect(user).not.toBeNull();
      expect(user?.username).toBe('admin');
      expect(user?.role).toBe('admin');
    });
  });

  describe('validateAdminApiKey', () => {
    it('should validate correct API key', () => {
      const result = authService.validateAdminApiKey('test-admin-api-key-16');
      expect(result).toBe(true);
    });

    it('should reject incorrect API key', () => {
      const result = authService.validateAdminApiKey('wrong-api-key');
      expect(result).toBe(false);
    });
  });

  describe('registerUser', () => {
    it('should register a new user', () => {
      const username = `testuser_${Date.now()}`;
      const user = authService.registerUser(username, 'password123');
      
      expect(user).not.toBeNull();
      expect(user?.username).toBe(username);
      expect(user?.role).toBe('user');
    });

    it('should return null for existing username', () => {
      const user = authService.registerUser('admin', 'password123');
      expect(user).toBeNull();
    });
  });
});
