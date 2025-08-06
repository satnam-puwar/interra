import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { FirebaseAuthService } from './firebase-auth.service';
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { ValidationError } from '@intterra/errors';

// Mock firebase-admin modules
vi.mock('firebase-admin/app', () => ({
  initializeApp: vi.fn(),
  cert: vi.fn(),
  getApps: vi.fn(() => []),
}));

vi.mock('firebase-admin/auth', () => ({
  getAuth: vi.fn(() => ({
    verifyIdToken: vi.fn(),
  })),
}));

describe('FirebaseAuthService', () => {
  let service: FirebaseAuthService;
  let mockAuth: MockedObject<ReturnType<typeof getAuth>>;

  beforeEach(() => {
    // Reset all mocks and environment
    vi.clearAllMocks();
    vi.resetModules();

    // Set valid environment variables
    process.env.FIREBASE_PROJECT_ID = 'test-project';
    process.env.FIREBASE_PRIVATE_KEY = 'test-private-key';
    process.env.FIREBASE_CLIENT_EMAIL = 'test@example.com';

    // Create service instance
    service = new FirebaseAuthService();

    // Get mocked auth instance
    mockAuth = getAuth() as MockedObject<ReturnType<typeof getAuth>>;
  });

  describe('constructor', () => {
    it.only('should initialize Firebase when no apps exist', () => {
      expect(initializeApp).toHaveBeenCalled();
      expect(cert).toHaveBeenCalledWith({
        projectId: 'test-project',
        privateKey: 'test-private-key',
        clientEmail: 'test@example.com'
      });
    });

    it('should not initialize Firebase if app already exists', () => {
      vi.mocked(getApps).mockReturnValue([{} as any]);
      new FirebaseAuthService();
      expect(initializeApp).not.toHaveBeenCalled();
    });

    it('should throw ValidationError when environment variables are missing', () => {
      // Arrange
      delete process.env.FIREBASE_PROJECT_ID;
      delete process.env.FIREBASE_PRIVATE_KEY;
      delete process.env.FIREBASE_CLIENT_EMAIL;

      // Act & Assert
      expect(() => new FirebaseAuthService()).toThrow(
        new ValidationError('Missing required environment variables: FIREBASE_PROJECT_ID, FIREBASE_PRIVATE_KEY, FIREBASE_CLIENT_EMAIL')
      );
    });

    it('should throw ValidationError when environment variables are empty', () => {
      // Arrange
      process.env.FIREBASE_PROJECT_ID = '';
      process.env.FIREBASE_PRIVATE_KEY = '   ';
      process.env.FIREBASE_CLIENT_EMAIL = '\n';

      // Act & Assert
      expect(() => new FirebaseAuthService()).toThrow(
        new ValidationError('Missing required environment variables: FIREBASE_PROJECT_ID, FIREBASE_PRIVATE_KEY, FIREBASE_CLIENT_EMAIL')
      );
    });
  });

  describe('verifyFirebaseToken', () => {
    const validToken = 'valid-firebase-token';
    const appleProfile = {
      uid: 'apple-uid',
      email: 'apple@example.com',
      name: 'Apple User',
      given_name: 'Apple',
      family_name: 'User',
      picture: null,
      firebase: {
        identities: {
          'apple.com': ['apple-provider-id']
        }
      }
    };

    const googleProfile = {
      uid: 'google-uid',
      email: 'google@example.com',
      name: 'Google User',
      given_name: 'Google',
      family_name: 'User',
      picture: 'http://example.com/avatar.jpg',
      firebase: {
        identities: {
          'google.com': ['google-provider-id']
        }
      }
    };

    it('should verify valid Apple token successfully', async () => {
      // Arrange
      mockAuth.verifyIdToken.mockResolvedValue(appleProfile as any);

      // Act
      const result = await service.verifyFirebaseToken(validToken);

      // Assert
      expect(result).toEqual({
        uid: 'apple-uid',
        email: 'apple@example.com',
        displayName: 'Apple User',
        firstName: 'Apple',
        lastName: 'User',
        provider: 'apple.com',
        picture: null,
        providerId: 'apple-provider-id'
      });
    });

    it('should verify valid Google token successfully', async () => {
      // Arrange
      mockAuth.verifyIdToken.mockResolvedValue(googleProfile as any);

      // Act
      const result = await service.verifyFirebaseToken(validToken);

      // Assert
      expect(result).toEqual({
        uid: 'google-uid',
        email: 'google@example.com',
        displayName: 'Google User',
        firstName: 'Google',
        lastName: 'User',
        provider: 'google.com',
        picture: 'http://example.com/avatar.jpg',
        providerId: 'google-provider-id'
      });
    });

    it('should throw ValidationError for empty token', async () => {
      await expect(service.verifyFirebaseToken('')).rejects.toThrow(
        new ValidationError('Invalid Firebase ID token provided')
      );
    });

    it('should throw ValidationError for non-string token', async () => {
      await expect(service.verifyFirebaseToken(null as any)).rejects.toThrow(
        new ValidationError('Invalid Firebase ID token provided')
      );
    });

    it('should throw ValidationError when no provider found', async () => {
      // Arrange
      const profileWithoutProvider = {
        ...appleProfile,
        firebase: { identities: {} }
      };
      mockAuth.verifyIdToken.mockResolvedValue(profileWithoutProvider as any);

      // Act & Assert
      await expect(service.verifyFirebaseToken(validToken)).rejects.toThrow(
        new ValidationError('No provider information found in token')
      );
    });

    it('should use uid when providerId is missing', async () => {
      // Arrange
      const profileWithoutProviderId = {
        ...appleProfile,
        firebase: {
          identities: {
            'apple.com': [] // Empty array
          }
        }
      };
      mockAuth.verifyIdToken.mockResolvedValue(profileWithoutProviderId as any);

      // Act
      const result = await service.verifyFirebaseToken(validToken);

      // Assert
      expect(result.providerId).toBe('apple-uid');
    });

    it('should handle name extraction from displayName', async () => {
      // Arrange
      const profileWithoutNames = {
        ...appleProfile,
        given_name: undefined,
        family_name: undefined,
        name: 'First Last'
      };
      mockAuth.verifyIdToken.mockResolvedValue(profileWithoutNames as any);

      // Act
      const result = await service.verifyFirebaseToken(validToken);

      // Assert
      expect(result.firstName).toBe('First');
      expect(result.lastName).toBe('Last');
    });

    it('should handle empty name fields', async () => {
      // Arrange
      const namelessProfile = {
        ...appleProfile,
        given_name: undefined,
        family_name: undefined,
        name: undefined
      };
      mockAuth.verifyIdToken.mockResolvedValue(namelessProfile as any);

      // Act
      const result = await service.verifyFirebaseToken(validToken);

      // Assert
      expect(result.firstName).toBe('');
      expect(result.lastName).toBe('');
    });

    it('should throw ValidationError for invalid token', async () => {
      // Arrange
      mockAuth.verifyIdToken.mockRejectedValue(new Error('Invalid token'));

      // Act & Assert
      await expect(service.verifyFirebaseToken(validToken)).rejects.toThrow(
        new ValidationError('Invalid or expired Firebase ID token')
      );
    });

    it('should rethrow ValidationError', async () => {
      // Arrange
      const customError = new ValidationError('Custom validation error');
      mockAuth.verifyIdToken.mockRejectedValue(customError);

      // Act & Assert
      await expect(service.verifyFirebaseToken(validToken)).rejects.toThrow(
        customError
      );
    });
  });
});