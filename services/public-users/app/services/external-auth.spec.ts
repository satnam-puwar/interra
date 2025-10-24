import type { MockedObject } from 'vitest';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ExternalAuthService } from './external-auth';
import { ValidationError } from '@intterra/errors';
import type {
  IFirebaseAuthService,
  IGoogleAuthService,
  IUserRepository,
  TokenStore,
} from '@domain/interfaces';
import { User } from '@domain/entities';

// Mock JWT
vi.mock('jsonwebtoken', () => ({
  default: {
    sign: vi.fn(() => 'mock-jwt-token'),
    decode: vi.fn(() => ({
      exp: Math.floor(Date.now() / 1000) + 3600, // 1 hour from now
    })),
  },
}));

const mockUser = User.create({
  email: 'test2@example.com',
  firstName: 'Jane',
  lastName: 'Doe',
  password: '',
  providerId: 'google123',
});

const mockUserRepo: MockedObject<IUserRepository> = {
  getByEmail: vi.fn(),
  save: vi.fn(),
  deleteById: vi.fn(),
  getById: vi.fn(),
};

const mockGoogleAuthService: MockedObject<IGoogleAuthService> = {
  verifyToken: vi.fn(),
};

const mockFirebaseAuthService: MockedObject<IFirebaseAuthService> = {
  verifyFirebaseToken: vi.fn(),
};

const mockTokenStore: MockedObject<TokenStore> = {
  storeAccessToken: vi.fn(),
  storeRefreshToken: vi.fn(),
  getAccessTokenUserId: vi.fn(),
  getRefreshTokenUserId: vi.fn(),
  revokeRefreshToken: vi.fn(),
  revokeAccessToken: vi.fn(),
};

describe('ExternalAuthService', () => {
  let service: ExternalAuthService;

  beforeEach(() => {
    service = new ExternalAuthService(
      mockUserRepo as MockedObject<IUserRepository>,
      mockGoogleAuthService as any,
      mockFirebaseAuthService as any,
      mockTokenStore as MockedObject<TokenStore>,
    );
    vi.clearAllMocks();
    // Reset environment variables (support both hyphenated and underscored names)
    vi.unstubAllEnvs();
    vi.stubEnv('JWT_SECRET', 'mock-secret');
  });

  describe('processExternalSignup', () => {
    it('should throw ValidationError for unsupported providers', async () => {
      const invalidPayload = {
        provider: 'invalid-provider' as any,
        providerToken: 'token123',
        providerUserData: {
          email: 'test@example.com',
          name: 'Test User',
          providerId: 'provider123',
        },
      };

      await expect(service.processExternalSignup(invalidPayload)).rejects.toThrow(ValidationError);
    });

    it('should process Google signup and create new user', async () => {
      // Arrange
      mockGoogleAuthService.verifyToken.mockResolvedValue({
        email: 'john@example.com',
        firstName: 'John',
        lastName: 'Doe',
        providerId: 'google123',
        picture: 'https://example.com/pic.jpg',
      });
      mockUserRepo.getByEmail.mockResolvedValue(null);
      mockUserRepo.save.mockResolvedValue(mockUser);

      const payload = {
        provider: 'google' as const,
        providerToken: 'valid-google-token',
        providerUserData: {
          email: 'john@example.com',
          name: 'John Doe',
          providerId: 'google123',
        },
      };

      // Act
      const result = await service.processExternalSignup(payload);

      // Assert
      expect(mockGoogleAuthService.verifyToken).toHaveBeenCalledWith('valid-google-token');
      expect(mockUserRepo.getByEmail).toHaveBeenCalledWith('john@example.com');
      expect(mockUserRepo.save).toHaveBeenCalledWith(expect.any(User));
      const calls1 = (mockUserRepo.save as any).mock.calls as unknown[];
      const [firstCall1] = calls1 as [unknown[]];
      const [savedUser] = firstCall1 as [User];
      expect({
        providerId: savedUser.attributes.providerId,
        password: savedUser.password,
        email: savedUser.email,
        firstName: savedUser.attributes.firstName,
        lastName: savedUser.attributes.lastName,
        picture: savedUser.attributes.picture,
      }).toEqual({
        providerId: 'google123',
        password: '',
        email: 'john@example.com',
        firstName: 'John',
        lastName: 'Doe',
        picture: 'https://example.com/pic.jpg',
      });
      expect(result.user).toEqual(mockUser);
      expect(result.accessToken).toBe('mock-jwt-token');
      expect(result.redirectUrl).toBe('/view-public-information');

      // Verify both access and refresh tokens are stored
      expect(mockTokenStore.storeAccessToken).toHaveBeenCalledWith(
        'mock-jwt-token',
        mockUser.id.attributes.value,
        expect.any(Number), // TTL validated separately below
      );
      expect(mockTokenStore.storeRefreshToken).toHaveBeenCalledWith(
        'mock-jwt-token',
        mockUser.id.attributes.value,
        expect.any(Number), // TTL validated separately below
      );

      // Verify TTL values are within expected range (allowing for timing tolerance)

      const [firstAccessCall] = mockTokenStore.storeAccessToken.mock.calls as unknown as [
        unknown[],
      ];
      const [, , accessTokenTTL] = firstAccessCall as [unknown, unknown, number];

      const [firstRefreshCall] = mockTokenStore.storeRefreshToken.mock.calls as unknown as [
        unknown[],
      ];
      const [, , refreshTokenTTL] = firstRefreshCall as [unknown, unknown, number];

      expect(accessTokenTTL).toBeGreaterThanOrEqual(3598); // Allow 2s tolerance
      expect(accessTokenTTL).toBeLessThanOrEqual(3602);
      expect(refreshTokenTTL).toBeGreaterThanOrEqual(3598);
      expect(refreshTokenTTL).toBeLessThanOrEqual(3602);
    });

    it('should process Google signup with existing user and update login time', async () => {
      // Arrange
      mockGoogleAuthService.verifyToken.mockResolvedValue({
        email: 'existing@example.com',
        firstName: 'Existing',
        lastName: 'User',
        providerId: 'google456',
        picture: '',
      });
      mockUserRepo.getByEmail.mockResolvedValue(mockUser);

      const payload = {
        provider: 'google' as const,
        providerToken: 'valid-google-token',
        providerUserData: {
          email: 'existing@example.com',
          name: 'Existing User',
          providerId: 'google456',
        },
      };

      // Act
      const result = await service.processExternalSignup(payload);

      // Assert
      expect(mockUserRepo.save).toHaveBeenCalledWith(expect.any(User));
      const calls2 = (mockUserRepo.save as any).mock.calls as unknown[];
      const [firstCall2] = calls2 as [unknown[]];
      const [updatedUser] = firstCall2 as [User];
      expect(updatedUser).toBe(mockUser); // existing user instance reused
      expect(updatedUser.attributes.lastLoginAt).toBeInstanceOf(Date);
      expect(result.accessToken).toBe('mock-jwt-token');

      // Verify both access and refresh tokens are stored for existing user too
      expect(mockTokenStore.storeAccessToken).toHaveBeenCalledWith(
        'mock-jwt-token',
        mockUser.id.attributes.value,
        expect.any(Number), // TTL validated separately below
      );
      expect(mockTokenStore.storeRefreshToken).toHaveBeenCalledWith(
        'mock-jwt-token',
        mockUser.id.attributes.value,
        expect.any(Number), // TTL validated separately below
      );

      // Verify TTL values are within expected range (allowing for timing tolerance)

      const [firstAccessCall2] = mockTokenStore.storeAccessToken.mock.calls as unknown as [
        unknown[],
      ]; // First call in this test
      const [, , accessTokenTTL] = firstAccessCall2 as [unknown, unknown, number];

      const [firstRefreshCall2] = mockTokenStore.storeRefreshToken.mock.calls as unknown as [
        unknown[],
      ];
      const [, , refreshTokenTTL] = firstRefreshCall2 as [unknown, unknown, number];

      expect(accessTokenTTL).toBeGreaterThanOrEqual(3598); // Allow 2s tolerance
      expect(accessTokenTTL).toBeLessThanOrEqual(3602);
      expect(refreshTokenTTL).toBeGreaterThanOrEqual(3598);
      expect(refreshTokenTTL).toBeLessThanOrEqual(3602);
    });

    it('should process Apple signup successfully', async () => {
      // Arrange
      mockFirebaseAuthService.verifyFirebaseToken.mockResolvedValue({
        email: 'alice@example.com',
        firstName: 'Alice',
        lastName: 'Smith',
        uid: 'apple456',
        picture: '',
        provider: 'apple.com',
        providerId: 'id',
      });
      mockUserRepo.getByEmail.mockResolvedValue(null);
      mockUserRepo.save.mockResolvedValue(mockUser);

      const payload = {
        provider: 'apple' as const,
        providerToken: 'firebase-token',
        providerUserData: {
          email: 'alice@example.com',
          name: 'Alice Smith',
          providerId: 'apple456',
        },
      };

      // Act
      const result = await service.processExternalSignup(payload);

      // Assert
      expect(mockFirebaseAuthService.verifyFirebaseToken).toHaveBeenCalledWith('firebase-token');
      expect(mockUserRepo.save).toHaveBeenCalledWith(expect.any(User));
      const calls3 = (mockUserRepo.save as any).mock.calls as unknown[];
      const [firstCall3] = calls3 as [unknown[]];
      const [savedUser] = firstCall3 as [User];
      expect({
        providerId: savedUser.attributes.providerId,
        password: savedUser.password,
        email: savedUser.email,
        firstName: savedUser.attributes.firstName,
        lastName: savedUser.attributes.lastName,
        picture: savedUser.attributes.picture,
        lastLoginAt: savedUser.attributes.lastLoginAt instanceof Date,
      }).toEqual({
        providerId: 'apple456',
        password: '',
        email: 'alice@example.com',
        firstName: 'Alice',
        lastName: 'Smith',
        picture: '',
        lastLoginAt: true,
      });
      expect(result.redirectUrl).toBe('/view-public-information');
    });

    it('should handle Apple signup with name parsing from providerUserData', async () => {
      // Arrange
      mockFirebaseAuthService.verifyFirebaseToken.mockResolvedValue({
        email: 'bob@example.com',
        firstName: 'first',
        lastName: 'last',
        uid: 'apple789',
        picture: '',
        provider: 'apple.com',
        providerId: 'id',
      });
      mockUserRepo.getByEmail.mockResolvedValue(null);
      mockUserRepo.save.mockResolvedValue(mockUser);

      const payload = {
        provider: 'apple' as const,
        providerToken: 'firebase-token',
        providerUserData: {
          email: 'bob@example.com',
          name: 'Bob Johnson Wilson',
          providerId: 'apple789',
        },
      };

      // Act
      await service.processExternalSignup(payload);

      // Assert
      expect(mockUserRepo.save).toHaveBeenCalledWith(expect.any(User));
      const calls4 = (mockUserRepo.save as any).mock.calls as unknown[];
      const [firstCall4] = calls4 as [unknown[]];
      const [savedUser] = firstCall4 as [User];
      expect({
        providerId: savedUser.attributes.providerId,
        password: savedUser.password,
        email: savedUser.email,
        firstName: savedUser.attributes.firstName,
        lastName: savedUser.attributes.lastName,
        picture: savedUser.attributes.picture,
        lastLoginAt: savedUser.attributes.lastLoginAt instanceof Date,
      }).toEqual({
        providerId: 'apple789',
        password: '',
        email: 'bob@example.com',
        firstName: 'first',
        lastName: 'last',
        picture: '',
        lastLoginAt: true,
      });
    });

    it('should throw error when Apple provider mismatch occurs', async () => {
      // Arrange
      mockFirebaseAuthService.verifyFirebaseToken.mockResolvedValue({
        provider: 'google.com',
        email: '',
        providerId: 'id',
        uid: '',
      });

      const payload = {
        provider: 'apple' as const,
        providerToken: 'firebase-token',
        providerUserData: {
          email: 'test@example.com',
          name: 'Apple User',
          providerId: 'apple123',
        },
      };

      // Act & Assert
      await expect(service.processExternalSignup(payload)).rejects.toThrow(ValidationError);
    });

    it('should throw error for Microsoft provider (not implemented)', async () => {
      const payload = {
        provider: 'microsoft' as const,
        providerToken: 'ms-token',
        providerUserData: {
          email: 'test@example.com',
          name: 'MS User',
          providerId: 'ms123',
        },
      };

      await expect(service.processExternalSignup(payload)).rejects.toThrow(ValidationError);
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
          providerId: 'google123',
        },
      };

      // Act & Assert
      await expect(service.processExternalSignup(payload)).rejects.toThrow('Invalid Google token');
    });

    it('should handle errors from Firebase auth service', async () => {
      // Arrange
      mockFirebaseAuthService.verifyFirebaseToken.mockRejectedValue(
        new Error('Invalid Firebase token'),
      );

      const payload = {
        provider: 'apple' as const,
        providerToken: 'invalid-token',
        providerUserData: {
          email: 'test@example.com',
          name: 'Test User',
          providerId: 'apple123',
        },
      };

      // Act & Assert
      await expect(service.processExternalSignup(payload)).rejects.toThrow(
        'Invalid Firebase token',
      );
    });
  });

  describe('JWT generation', () => {
    it('should throw error if JWT_SECRET is empty string', async () => {
      // Arrange
      // empty JWT_SECRET to simulate absent secret
      vi.stubEnv('JWT_SECRET', '');

      const payload = {
        provider: 'google' as const,
        providerToken: 'token',
        providerUserData: {
          email: 'test@example.com',
          name: 'Test User',
          providerId: 'google123',
        },
      };

      mockGoogleAuthService.verifyToken.mockResolvedValue({
        email: 'test@example.com',
        firstName: 'Test',
        lastName: 'User',
        providerId: 'google123',
        picture: '',
      });
      mockUserRepo.getByEmail.mockResolvedValue(null);
      mockUserRepo.save.mockResolvedValue(mockUser);

      // Act & Assert
      await expect(service.processExternalSignup(payload)).rejects.toThrow(
        'JWT_SECRET environment variable is not set.',
      );
    });

    it('should throw error if JWT_SECRET is empty string', async () => {
      // Arrange
      // empty JWT_SECRET env name to simulate missing secret
      vi.stubEnv('JWT_SECRET', '');

      const payload = {
        provider: 'google' as const,
        providerToken: 'token',
        providerUserData: {
          email: 'test@example.com',
          name: 'Test User',
          providerId: 'google123',
        },
      };

      mockGoogleAuthService.verifyToken.mockResolvedValue({
        email: 'test@example.com',
        firstName: 'Test',
        lastName: 'User',
        providerId: 'google123',
        picture: '',
      });
      mockUserRepo.getByEmail.mockResolvedValue(null);
      mockUserRepo.save.mockResolvedValue(mockUser);

      // Act & Assert
      await expect(service.processExternalSignup(payload)).rejects.toThrow(
        'JWT_SECRET environment variable is not set.',
      );
    });
  });
});
