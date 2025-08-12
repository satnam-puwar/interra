import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExternalAuthService } from './external-auth';
import { ValidationError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';

// Mock JWT
vi.mock('jsonwebtoken', () => ({
  default: {
    sign: vi.fn(() => 'mock-jwt-token')
  }
}));

// Mock User entity with proper structure
const mockUser = {
  id: new UUID('123e4567-e89b-12d3-a456-426614174000'),
  email: 'test@example.com',
  firstName: 'John',
  lastName: 'Doe',
  updateLastLogin: vi.fn(),
  attributes: {
    lastLoginAt: new Date('2025-01-01T00:00:00Z'),
    email: 'test@example.com',
    firstName: 'John',
    lastName: 'Doe'
  }
};

const mockUserRepo = {
  getByEmail: vi.fn(),
  add: vi.fn(),
  updateById: vi.fn()
};

const mockGoogleAuthService = {
  verifyToken: vi.fn()
};

const mockFirebaseAuthService = {
  verifyFirebaseToken: vi.fn()
};

describe('ExternalAuthService', () => {
  let service: ExternalAuthService;

  beforeEach(() => {
    service = new ExternalAuthService(
      mockUserRepo as any,
      mockGoogleAuthService as any,
      mockFirebaseAuthService as any
    );
    vi.clearAllMocks();
    // Reset environment variable
    process.env.JWT_SECRET = 'mock-secret';
  });

  describe('processExternalSignup', () => {
    it('should throw ValidationError for unsupported providers', async () => {
      const invalidPayload = {
        provider: 'invalid-provider' as any,
        providerToken: 'token123',
        providerUserData: {
          email: 'test@example.com',
          name: 'Test User',
          providerId: 'provider123'
        }
      };

      await expect(service.processExternalSignup(invalidPayload))
        .rejects.toThrow(ValidationError);
    });

    it('should process Google signup and create new user', async () => {
      // Arrange
      mockGoogleAuthService.verifyToken.mockResolvedValue({
        email: 'john@example.com',
        firstName: 'John',
        lastName: 'Doe',
        providerId: 'google123',
        picture: 'https://example.com/pic.jpg'
      });
      mockUserRepo.getByEmail.mockResolvedValue(null);
      mockUserRepo.add.mockResolvedValue(mockUser);

      const payload = {
        provider: 'google' as const,
        providerToken: 'valid-google-token',
        providerUserData: {
          email: 'john@example.com',
          name: 'John Doe',
          providerId: 'google123'
        }
      };

      // Act
      const result = await service.processExternalSignup(payload);

      // Assert
      expect(mockGoogleAuthService.verifyToken).toHaveBeenCalledWith('valid-google-token');
      expect(mockUserRepo.getByEmail).toHaveBeenCalledWith('john@example.com');
      expect(mockUserRepo.add).toHaveBeenCalledWith({
        providerId: 'google123',
        password: '',
        email: 'john@example.com',
        firstName: 'John',
        lastName: 'Doe',
        lastLoginAt: expect.any(Date),
        picture: 'https://example.com/pic.jpg'
      });
      expect(result.user).toEqual(mockUser);
      expect(result.accessToken).toBe('mock-jwt-token');
      expect(result.redirectUrl).toBe('/view-public-information');
    });

    it('should process Google signup with existing user and update login time', async () => {
      // Arrange
      mockGoogleAuthService.verifyToken.mockResolvedValue({
        email: 'existing@example.com',
        firstName: 'Existing',
        lastName: 'User',
        providerId: 'google456',
        picture: null
      });
      mockUserRepo.getByEmail.mockResolvedValue(mockUser);

      const payload = {
        provider: 'google' as const,
        providerToken: 'valid-google-token',
        providerUserData: {
          email: 'existing@example.com',
          name: 'Existing User',
          providerId: 'google456'
        }
      };

      // Act
      const result = await service.processExternalSignup(payload);

      // Assert
      expect(mockUser.updateLastLogin).toHaveBeenCalled();
      expect(mockUserRepo.updateById).toHaveBeenCalledWith(
        '[object Object]',
        { lastLoginAt: expect.any(Date) }
      );
      expect(result.accessToken).toBe('mock-jwt-token');
    });

    it('should process Apple signup successfully', async () => {
      // Arrange
      mockFirebaseAuthService.verifyFirebaseToken.mockResolvedValue({
        email: 'alice@example.com',
        firstName: 'Alice',
        lastName: 'Smith',
        uid: 'apple456',
        picture: null,
        provider: 'apple.com'
      });
      mockUserRepo.getByEmail.mockResolvedValue(null);
      mockUserRepo.add.mockResolvedValue(mockUser);

      const payload = {
        provider: 'apple' as const,
        providerToken: 'firebase-token',
        providerUserData: {
          email: 'alice@example.com',
          name: 'Alice Smith',
          providerId: 'apple456'
        }
      };

      // Act
      const result = await service.processExternalSignup(payload);

      // Assert
      expect(mockFirebaseAuthService.verifyFirebaseToken).toHaveBeenCalledWith('firebase-token');
      expect(mockUserRepo.add).toHaveBeenCalledWith({
        providerId: 'apple456',
        password: '',
        email: 'alice@example.com',
        firstName: 'Alice',
        lastName: 'Smith',
        lastLoginAt: expect.any(Date),
        picture: null
      });
      expect(result.redirectUrl).toBe('/view-public-information');
    });

    it('should handle Apple signup with name parsing from providerUserData', async () => {
      // Arrange
      mockFirebaseAuthService.verifyFirebaseToken.mockResolvedValue({
        email: 'bob@example.com',
        firstName: null,
        lastName: null,
        uid: 'apple789',
        picture: null,
        provider: 'apple.com'
      });
      mockUserRepo.getByEmail.mockResolvedValue(null);
      mockUserRepo.add.mockResolvedValue(mockUser);

      const payload = {
        provider: 'apple' as const,
        providerToken: 'firebase-token',
        providerUserData: {
          email: 'bob@example.com',
          name: 'Bob Johnson Wilson',
          providerId: 'apple789'
        }
      };

      // Act
      await service.processExternalSignup(payload);

      // Assert
      expect(mockUserRepo.add).toHaveBeenCalledWith({
        providerId: 'apple789',
        password: '',
        email: 'bob@example.com',
        firstName: 'Bob',
        lastName: 'Johnson Wilson',
        lastLoginAt: expect.any(Date),
        picture: null
      });
    });

    it('should throw error when Apple provider mismatch occurs', async () => {
      // Arrange
      mockFirebaseAuthService.verifyFirebaseToken.mockResolvedValue({
        provider: 'google.com'
      });

      const payload = {
        provider: 'apple' as const,
        providerToken: 'firebase-token',
        providerUserData: {
          email: 'test@example.com',
          name: 'Apple User',
          providerId: 'apple123'
        }
      };

      // Act & Assert
      await expect(service.processExternalSignup(payload))
        .rejects.toThrow(ValidationError);
    });

    it('should throw error for Microsoft provider (not implemented)', async () => {
      const payload = {
        provider: 'microsoft' as const,
        providerToken: 'ms-token',
        providerUserData: {
          email: 'test@example.com',
          name: 'MS User',
          providerId: 'ms123'
        }
      };

      await expect(service.processExternalSignup(payload))
        .rejects.toThrow(ValidationError);
    });

    it('should handle errors from Google auth service', async () => {
      // Arrange
      mockGoogleAuthService.verifyToken.mockRejectedValue(new Error('Invalid Google token'));

      const payload = {
        provider: 'google' as const,
        providerToken: 'invalid-token',
        providerUserData: {
          email: 'test@example.com',
          name: 'Test User',
          providerId: 'google123'
        }
      };

      // Act & Assert
      await expect(service.processExternalSignup(payload))
        .rejects.toThrow('Invalid Google token');
    });

    it('should handle errors from Firebase auth service', async () => {
      // Arrange
      mockFirebaseAuthService.verifyFirebaseToken.mockRejectedValue(new Error('Invalid Firebase token'));

      const payload = {
        provider: 'apple' as const,
        providerToken: 'invalid-token',
        providerUserData: {
          email: 'test@example.com',
          name: 'Test User',
          providerId: 'apple123'
        }
      };

      // Act & Assert
      await expect(service.processExternalSignup(payload))
        .rejects.toThrow('Invalid Firebase token');
    });
  });

  describe('JWT generation', () => {
    it('should throw error if JWT_SECRET is missing', async () => {
      // Arrange
      delete process.env.JWT_SECRET;

      const payload = {
        provider: 'google' as const,
        providerToken: 'token',
        providerUserData: {
          email: 'test@example.com',
          name: 'Test User',
          providerId: 'google123'
        }
      };

      mockGoogleAuthService.verifyToken.mockResolvedValue({
        email: 'test@example.com',
        firstName: 'Test',
        lastName: 'User',
        providerId: 'google123',
        picture: null
      });
      mockUserRepo.getByEmail.mockResolvedValue(null);
      mockUserRepo.add.mockResolvedValue(mockUser);

      // Act & Assert
      await expect(service.processExternalSignup(payload))
        .rejects.toThrow('JWT_SECRET environment variable is not set.');
    });

    it('should throw error if JWT_SECRET is empty string', async () => {
      // Arrange
      process.env.JWT_SECRET = '';

      const payload = {
        provider: 'google' as const,
        providerToken: 'token',
        providerUserData: {
          email: 'test@example.com',
          name: 'Test User',
          providerId: 'google123'
        }
      };

      mockGoogleAuthService.verifyToken.mockResolvedValue({
        email: 'test@example.com',
        firstName: 'Test',
        lastName: 'User',
        providerId: 'google123',
        picture: null
      });
      mockUserRepo.getByEmail.mockResolvedValue(null);
      mockUserRepo.add.mockResolvedValue(mockUser);

      // Act & Assert
      await expect(service.processExternalSignup(payload))
        .rejects.toThrow('JWT_SECRET environment variable is not set.');
    });
  });
});
