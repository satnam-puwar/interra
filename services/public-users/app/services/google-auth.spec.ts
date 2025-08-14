import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GoogleAuthService } from './google-auth';

vi.mock('google-auth-library', () => ({
  OAuth2Client: vi.fn().mockImplementation(() => ({
    verifyIdToken: vi.fn()
  }))
}));

const mockPayload = {
  sub: 'google-sub-id',
  email: 'user@example.com',
  given_name: 'Sam',
  family_name: 'Smith',
  picture: 'https://pic.url/sam.jpg'
};

const createService = (): GoogleAuthService => {
  process.env['GOOGLE-CLIENT-ID'] = 'mock-google-client-id';
  return new GoogleAuthService();
};


describe('GoogleAuthService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env['GOOGLE-CLIENT-ID'] = 'mock-google-client-id';
  });

  it('should throw error if GOOGLE_CLIENT_ID is missing', () => {
    delete process.env['GOOGLE-CLIENT-ID'];
    expect(() => new GoogleAuthService()).toThrowError('GOOGLE_CLIENT_ID environment variable is not set.');
  });

  it('should throw UnauthorizedError for empty token', async () => {
    const service = createService();
    await expect(service.verifyToken('')).rejects.toThrowError('Invalid Google provider token: token is missing.');
  });

  it('should throw UnauthorizedError when payload is missing', async () => {
    const service = createService();
    const verifyIdToken = vi.fn().mockResolvedValue({ getPayload: () => null });
    service.setClientForTest({ verifyIdToken } as any);

    await expect(service.verifyToken('valid-token')).rejects.toThrowError('Invalid Google provider token: payload is missing.');
  });

  it('should throw ValidationError for missing required payload fields', async () => {
    const service = createService();
    const invalidPayload = {
      sub: '',
      email: '',
      given_name: '',
      family_name: '',
      picture: ''
    };
    const verifyIdToken = vi.fn().mockResolvedValue({ getPayload: () => invalidPayload });
    service.setClientForTest({ verifyIdToken } as any);

    await expect(service.verifyToken('token')).rejects.toThrowError('Missing required fields in Google token payload (sub, email, given_name, family_name).');
  });

  it('should return valid GoogleUserProfile from payload', async () => {
    const service = createService();
    const verifyIdToken = vi.fn().mockResolvedValue({ getPayload: () => mockPayload });
    service.setClientForTest({ verifyIdToken } as any);

    const result = await service.verifyToken('valid-token');

    expect(result).toEqual({
      providerId: 'google-sub-id',
      email: 'user@example.com',
      firstName: 'Sam',
      lastName: 'Smith',
      picture: 'https://pic.url/sam.jpg'
    });
  });

  it('should throw UnauthorizedError for token verification failure', async () => {
    const service = createService();
    const verifyIdToken = vi.fn().mockRejectedValue(new Error('Google API error'));
    service.setClientForTest({ verifyIdToken } as any);

    await expect(service.verifyToken('bad-token')).rejects.toThrowError('Invalid Google provider token.');
  });
});
