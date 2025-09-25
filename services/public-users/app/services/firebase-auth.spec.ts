import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { FirebaseAuthService } from './firebase-auth';

// Shared mock for verifyIdToken so we can adjust behavior per test without touching private members
const verifyIdTokenMock = vi.fn();

// Mock firebase-admin modules
vi.mock('firebase-admin/app', () => ({
  initializeApp: vi.fn(),
  getApps: vi.fn(() => []),
  cert: vi.fn(),
}));
vi.mock('firebase-admin/auth', () => ({
  getAuth: vi.fn(() => ({ verifyIdToken: verifyIdTokenMock })),
}));

const mockDecodedToken = {
  uid: 'firebase-uid',
  email: 'user@example.com',
  name: 'Jane Doe',
  given_name: 'Jane',
  family_name: 'Doe',
  picture: 'https://pic.url/jane.jpg',
  firebase: {
    identities: {
      'apple.com': ['apple-id-123'],
    },
  },
};

describe('FirebaseAuthService', () => {
  let service: FirebaseAuthService;

  beforeEach(() => {
    vi.clearAllMocks(); // resets mocked modules
    verifyIdTokenMock.mockReset(); // ensure previous implementations are cleared
    // Set required environment variables for each test
    vi.stubEnv('FIREBASE_PROJECT_ID', 'mock-project-id');
    vi.stubEnv('FIREBASE_PRIVATE_KEY', 'mock-private-key');
    vi.stubEnv('FIREBASE_CLIENT_EMAIL', 'mock-client@example.com');

    service = new FirebaseAuthService();
  });

  afterEach(() => {
    vi.unstubAllEnvs(); // clean up environment variable stubs
  });

  it('should throw error for invalid idToken', async () => {
    await expect(service.verifyFirebaseToken('')).rejects.toThrowError(
      'Invalid Firebase ID token provided',
    );
    await expect(service.verifyFirebaseToken(null as unknown as string)).rejects.toThrowError(
      'Invalid Firebase ID token provided',
    );
  });

  it('should throw error if no provider info is found', async () => {
    verifyIdTokenMock.mockResolvedValue({ firebase: { identities: {} } });
    await expect(service.verifyFirebaseToken('valid-token')).rejects.toThrowError(
      'No provider information found in token',
    );
  });

  it('should return user profile from decoded token', async () => {
    verifyIdTokenMock.mockResolvedValue(mockDecodedToken);
    const result = await service.verifyFirebaseToken('valid-token');
    expect(result).toEqual({
      uid: 'firebase-uid',
      email: 'user@example.com',
      displayName: 'Jane Doe',
      firstName: 'Jane',
      lastName: 'Doe',
      provider: 'apple.com',
      picture: 'https://pic.url/jane.jpg',
      providerId: 'apple-id-123',
    });
  });

  it('should fallback to uid if providerId is missing or not an array', async () => {
    const tokenWithoutProviderId = {
      ...mockDecodedToken,
      firebase: { identities: { 'apple.com': undefined } },
    };
    verifyIdTokenMock.mockResolvedValue(tokenWithoutProviderId);
    const result = await service.verifyFirebaseToken('valid-token');
    expect(result.providerId).toBe(result.uid);
  });

  it('should handle unexpected error and throw as ValidationError', async () => {
    verifyIdTokenMock.mockRejectedValue(new Error('Firebase failure'));
    await expect(service.verifyFirebaseToken('bad-token')).rejects.toThrowError(
      'Invalid or expired Firebase ID token',
    );
  });
});
