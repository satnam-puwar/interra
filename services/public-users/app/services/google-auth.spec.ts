import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { GoogleAuthService } from './google-auth';

// Shared mock to control verifyIdToken behavior without mutating private client
const verifyIdTokenMock = vi.fn();

vi.mock('google-auth-library', () => ({
  OAuth2Client: vi.fn().mockImplementation(() => ({
    verifyIdToken: verifyIdTokenMock,
  })),
}));

const mockPayload = {
  sub: 'google-sub-id',
  email: 'user@example.com',
  given_name: 'Sam',
  family_name: 'Smith',
  picture: 'https://pic.url/sam.jpg',
};

const createService = (): GoogleAuthService => {
  vi.stubEnv('GOOGLE_CLIENT_IDS', 'mock-google-client-id');
  return new GoogleAuthService();
};

describe('GoogleAuthService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    verifyIdTokenMock.mockReset();
    vi.stubEnv('GOOGLE_CLIENT_IDS', 'mock-google-client-id');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('should throw error if GOOGLE_CLIENT_IDS is missing', () => {
    vi.stubEnv('GOOGLE_CLIENT_IDS', undefined);
    expect(() => new GoogleAuthService()).toThrowError(
      'GOOGLE_CLIENT_IDS environment variable is not set.',
    );
  });

  it('should throw error if GOOGLE_CLIENT_IDS is an empty string', () => {
    vi.stubEnv('GOOGLE_CLIENT_IDS', '');
    expect(() => new GoogleAuthService()).toThrowError(
      'GOOGLE_CLIENT_IDS environment variable is not set.',
    );
  });

  it('should throw error if GOOGLE_CLIENT_IDS contains only whitespace/commas', () => {
    vi.stubEnv('GOOGLE_CLIENT_IDS', ' ,  ,  ');
    expect(() => new GoogleAuthService()).toThrowError(
      'GOOGLE_CLIENT_IDS environment variable is not set.',
    );
  });

  it('should throw UnauthorizedError for empty token', async () => {
    const service = createService();
    await expect(service.verifyToken('')).rejects.toThrowError(
      'Invalid Google provider token: token is missing.',
    );
  });

  it('should throw UnauthorizedError when payload is missing', async () => {
    const service = createService();
    verifyIdTokenMock.mockResolvedValue({ getPayload: () => null });
    await expect(service.verifyToken('valid-token')).rejects.toThrowError(
      'Invalid Google provider token: payload is missing.',
    );
  });

  it('should throw ValidationError for missing required payload fields', async () => {
    const service = createService();
    const invalidPayload = { sub: '', email: '', given_name: '', family_name: '', picture: '' };
    verifyIdTokenMock.mockResolvedValue({ getPayload: () => invalidPayload });
    await expect(service.verifyToken('token')).rejects.toThrowError(
      'Missing required fields in Google token payload (sub, email, given_name, family_name).',
    );
  });

  it('should return valid GoogleUserProfile from payload', async () => {
    const service = createService();
    verifyIdTokenMock.mockResolvedValue({ getPayload: () => mockPayload });
    const result = await service.verifyToken('valid-token');
    expect(result).toEqual({
      providerId: 'google-sub-id',
      email: 'user@example.com',
      firstName: 'Sam',
      lastName: 'Smith',
      picture: 'https://pic.url/sam.jpg',
    });
  });

  it('should throw UnauthorizedError for token verification failure', async () => {
    const service = createService();
    verifyIdTokenMock.mockRejectedValue(new Error('Google API error'));
    await expect(service.verifyToken('bad-token')).rejects.toThrowError(
      'Invalid Google provider token.',
    );
  });
});
