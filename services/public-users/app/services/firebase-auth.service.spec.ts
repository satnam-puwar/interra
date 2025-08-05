import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FirebaseAuthService } from './firebase-auth.service';
import { ValidationError } from '@intterra/errors';

// Mock Firebase Admin
vi.mock('firebase-admin/app', () => ({
  initializeApp: vi.fn(),
  cert: vi.fn(),
  getApps: vi.fn(() => [])
}));

vi.mock('firebase-admin/auth', () => ({
  getAuth: vi.fn(() => ({
    verifyIdToken: vi.fn()
  }))
}));

describe('FirebaseAuthService', () => {
  let firebaseAuthService: FirebaseAuthService;
  let mockAuth: any;

  beforeEach(() => {
    vi.clearAllMocks();
    
    // Set up environment variables
    process.env.FIREBASE_PROJECT_ID = 'test-project';
    process.env.FIREBASE_PRIVATE_KEY = '-----BEGIN PRIVATE KEY-----\ntest-key\n-----END PRIVATE KEY-----';
    process.env.FIREBASE_CLIENT_EMAIL = 'test@test.iam.gserviceaccount.com';

    const { getAuth } = require('firebase-admin/auth');
    mockAuth = {
      verifyIdToken: vi.fn()
    };
    getAuth.mockReturnValue(mockAuth);

    firebaseAuthService = new FirebaseAuthService();
  });

  describe('verifyFirebaseToken', () => {
    it('should successfully verify an Apple ID token', async () => {
      const mockDecodedToken = {
        uid: 'test-uid',
        email: 'test@example.com',
        name: 'John Doe',
        given_name: 'John',
        family_name: 'Doe',
        picture: 'https://example.com/photo.jpg',
        firebase: {
          identities: {
            'apple.com': ['apple-user-id']
          }
        }
      };

      mockAuth.verifyIdToken.mockResolvedValue(mockDecodedToken);

      const result = await firebaseAuthService.verifyFirebaseToken('valid-token');

      expect(result).toEqual({
        uid: 'test-uid',
        email: 'test@example.com',
        displayName: 'John Doe',
        firstName: 'John',
        lastName: 'Doe',
        provider: 'apple.com',
        picture: 'https://example.com/photo.jpg',
        providerId: 'apple-user-id'
      });
    });

    it('should throw ValidationError for invalid token', async () => {
      mockAuth.verifyIdToken.mockRejectedValue(new Error('Invalid token'));

      await expect(firebaseAuthService.verifyFirebaseToken('invalid-token'))
        .rejects.toThrow(ValidationError);
    });

    it('should throw ValidationError for empty token', async () => {
      await expect(firebaseAuthService.verifyFirebaseToken(''))
        .rejects.toThrow('Invalid Firebase ID token provided');
    });

    it('should throw ValidationError when no provider information is found', async () => {
      const mockDecodedToken = {
        uid: 'test-uid',
        email: 'test@example.com',
        firebase: {
          identities: {}
        }
      };

      mockAuth.verifyIdToken.mockResolvedValue(mockDecodedToken);

      await expect(firebaseAuthService.verifyFirebaseToken('valid-token'))
        .rejects.toThrow('No provider information found in token');
    });
  });

  describe('environment validation', () => {
    it('should throw ValidationError when required environment variables are missing', () => {
      delete process.env.FIREBASE_PROJECT_ID;
      
      expect(() => new FirebaseAuthService())
        .toThrow('Missing required environment variables: FIREBASE_PROJECT_ID');
    });
  });
});
