import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FirebaseAuthService } from './firebase-auth';

// Test subclass to expose protected auth for mocking
class TestFirebaseAuthService extends FirebaseAuthService {
  public setAuth(auth: any): void {
    this.auth = auth;
  }
}

// Mock firebase-admin modules
vi.mock('firebase-admin/app', () => ({
  initializeApp: vi.fn(),
  getApps: vi.fn(() => []),
  cert: vi.fn(),
}));
vi.mock('firebase-admin/auth', (): Record<string, any> => {
  return {
    getAuth: () => ({
      verifyIdToken: vi.fn()
    })
  };
});


const mockDecodedToken = {
  uid: 'firebase-uid',
  email: 'user@example.com',
  name: 'Jane Doe',
  given_name: 'Jane',
  family_name: 'Doe',
  picture: 'https://pic.url/jane.jpg',
  firebase: {
    identities: {
      'apple.com': ['apple-id-123']
    }
  }
};

describe('FirebaseAuthService', () => {
  let service: TestFirebaseAuthService;
  const originalEnv = process.env;
  // do this process.env['']
  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
    process.env['FIREBASE-PROJECT-ID'] = 'mock-project-id';
    process.env['FIREBASE-PRIVATE-KEY'] = 'mock-private-key';
    process.env['FIREBASE-CLIENT-EMAIL'] = 'mock-client@example.com';
    service = new TestFirebaseAuthService();
  });

  it('should throw error for missing environment variables', () => {
    process.env['FIREBASE-CLIENT-EMAIL'] = '';
    expect(() => FirebaseAuthService.validateEnvironmentVariables()).toThrowError(
      /Missing required environment variables/
    );
  });

  it('should throw error for invalid idToken', async () => {
    await expect(service.verifyFirebaseToken('')).rejects.toThrowError('Invalid Firebase ID token provided');
    await expect(service.verifyFirebaseToken(null as unknown as string)).rejects.toThrowError('Invalid Firebase ID token provided');
  });

  it('should throw error if no provider info is found', async () => {
    const verifyIdToken = vi.fn().mockResolvedValue({
      firebase: { identities: {} }
    });
    service.setAuth({ verifyIdToken });

    await expect(service.verifyFirebaseToken('valid-token')).rejects.toThrowError('No provider information found in token');
  });

  it('should return user profile from decoded token', async () => {
    const verifyIdToken = vi.fn().mockResolvedValue(mockDecodedToken);
    service.setAuth({ verifyIdToken });

    const result = await service.verifyFirebaseToken('valid-token');
    expect(result).toEqual({
      uid: 'firebase-uid',
      email: 'user@example.com',
      displayName: 'Jane Doe',
      firstName: 'Jane',
      lastName: 'Doe',
      provider: 'apple.com',
      picture: 'https://pic.url/jane.jpg',
      providerId: 'apple-id-123'
    });
  });

  it('should fallback to uid if providerId is missing or not an array', async () => {
    const tokenWithoutProviderId = {
      ...mockDecodedToken,
      firebase: {
        identities: {
          'apple.com': undefined
        }
      }
    };
    const verifyIdToken = vi.fn().mockResolvedValue(tokenWithoutProviderId);
    service.setAuth({ verifyIdToken });

    const result = await service.verifyFirebaseToken('valid-token');
    expect(result.providerId).toBe(result.uid);
  });

  it('should handle unexpected error and throw as ValidationError', async () => {
    const verifyIdToken = vi.fn().mockRejectedValue(new Error('Firebase failure'));
    service.setAuth({ verifyIdToken });

    await expect(service.verifyFirebaseToken('bad-token')).rejects.toThrowError('Invalid or expired Firebase ID token');
  });
});
