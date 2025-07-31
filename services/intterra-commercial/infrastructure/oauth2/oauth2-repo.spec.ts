import { describe, it, expect, beforeEach, vi, type Mock } from 'vitest';
import jwt from 'jsonwebtoken';
import { ExternalAuthRepository } from './oauth2-repo';
import { getExternalauthConfig } from './oauth2-config';
import { UnauthorizedError } from '@intterra/errors';
import type { Oauth2CreatePayload, Oauth2Data } from '@domain/interfaces';

// Mock fetch
const mockFetch = vi.fn();
global.fetch = mockFetch;

// Mock jsonwebtoken
vi.mock('jsonwebtoken', () => ({
  default: {
    decode: vi.fn(),
  },
}));

// Mock config
vi.mock('./oauth2-config', () => ({
  getExternalauthConfig: vi.fn(),
}));

describe('ExternalAuthRepository', () => {
  let repository: ExternalAuthRepository;
  let mockJwtDecode: Mock;
  let mockGetConfig: Mock;
  let mockConfig: any;

  beforeEach(() => {
    // Reset all mocks
    vi.clearAllMocks();

    // Setup mocks
    mockJwtDecode = vi.mocked(jwt.decode);
    mockGetConfig = vi.mocked(getExternalauthConfig);

    // Setup default config
    mockConfig = {
      baseUrl: 'https://test-auth.example.com',
      clientId: 'test-client-id',
      clientSecret: 'test-client-secret',
      redirectUri: 'http://localhost:3000/callback',
      apiKey: 'test-api-key',
    };

    mockGetConfig.mockReturnValue(mockConfig);

    // Create repository instance
    repository = new ExternalAuthRepository();
  });

  describe('constructor', () => {
    it('should initialize with config', () => {
      expect(mockGetConfig).toHaveBeenCalledOnce();
      expect(repository).toBeInstanceOf(ExternalAuthRepository);
    });
  });

  describe('getAuthUrl', () => {
    it('should return correct authorization URL with parameters', async () => {
      const state = 'test-state-123';

      const result = await repository.getAuthUrl(state);

      expect(result).toEqual({
        authUrl: 'https://test-auth.example.com/oauth2/authorize?client_id=test-client-id&redirect_uri=http%3A%2F%2Flocalhost%3A3000%2Fcallback&response_type=code&scope=openid+email+profile&state=test-state-123'
      });
    });

    it('should handle empty redirect URI', async () => {
      mockConfig.redirectUri = '';
      const state = 'test-state';

      const result = await repository.getAuthUrl(state);

      expect(result.authUrl).toContain('redirect_uri=');
    });

    it('should handle null redirect URI', async () => {
      mockConfig.redirectUri = null;
      const state = 'test-state';

      const result = await repository.getAuthUrl(state);

      expect(result.authUrl).toContain('redirect_uri=');
    });
  });

  describe('exchangeCodeForTokens', () => {
    const mockTokenResponse = {
      access_token: 'test-access-token',
      id_token: 'test-id-token',
      scope: 'openid email profile',
      userId: 'test-user-id',
      token_type: 'Bearer',
    };

    it('should successfully exchange code for tokens', async () => {
      const code = 'test-auth-code';

      mockFetch.mockResolvedValue({
        ok: true,
        json: vi.fn().mockResolvedValue(mockTokenResponse),
      } as unknown as Response);

      const result = await repository.exchangeCodeForTokens(code);

      expect(mockFetch).toHaveBeenCalledWith(
        'https://test-auth.example.com/oauth2/token',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: 'grant_type=authorization_code&code=test-auth-code&client_id=test-client-id&client_secret=test-client-secret&redirect_uri=http%3A%2F%2Flocalhost%3A3000%2Fcallback',
        }
      );

      expect(result).toEqual({
        accessToken: 'test-access-token',
        idToken: 'test-id-token',
        scope: 'openid email profile',
        userId: 'test-user-id',
        tokenType: 'Bearer',
      });
    });

    it('should throw UnauthorizedError when fetch request fails', async () => {
      const code = 'test-auth-code';

      mockFetch.mockResolvedValue({
        ok: false,
        status: 400,
      });

      await expect(repository.exchangeCodeForTokens(code)).rejects.toThrow(UnauthorizedError);
      await expect(repository.exchangeCodeForTokens(code)).rejects.toThrow('Failed to exchange code for tokens');
    });

    it('should throw UnauthorizedError when fetch throws an error', async () => {
      const code = 'test-auth-code';
      const fetchError = new Error('Network error');

      mockFetch.mockRejectedValue(fetchError);

      await expect(repository.exchangeCodeForTokens(code)).rejects.toThrow(UnauthorizedError);
      await expect(repository.exchangeCodeForTokens(code)).rejects.toThrow('Failed to exchange code for tokens');
    });
  });

  describe('decodeIdToken', () => {
    it('should successfully decode valid ID token', async () => {
      const mockDecodedToken: Oauth2Data = {
        sub: 'test-user-id',
        email: 'test@example.com',
        emailVerified: true,
        preferredUsername: 'testuser',
        iat: 1234567890,
        exp: 1234567890,
        iss: 'test-issuer',
        aud: 'test-audience',
      };

      mockJwtDecode.mockReturnValue(mockDecodedToken);

      const result = await repository.decodeIdToken('test-id-token');

      expect(mockJwtDecode).toHaveBeenCalledWith('test-id-token');
      expect(result).toEqual(mockDecodedToken);
    });

    it('should throw UnauthorizedError when token has no sub claim', async () => {
      const mockDecodedToken = {
        email: 'test@example.com',
        // Missing 'sub' claim
      };

      mockJwtDecode.mockReturnValue(mockDecodedToken);

      await expect(repository.decodeIdToken('invalid-token')).rejects.toThrow(UnauthorizedError);
      await expect(repository.decodeIdToken('invalid-token')).rejects.toThrow('Invalid ID token');
    });

    it('should throw UnauthorizedError when token decode fails', async () => {
      mockJwtDecode.mockImplementation(() => {
        throw new Error('Invalid token');
      });

      await expect(repository.decodeIdToken('invalid-token')).rejects.toThrow(UnauthorizedError);
      await expect(repository.decodeIdToken('invalid-token')).rejects.toThrow('Invalid ID token');
    });

    it('should throw UnauthorizedError when decoded token is null', async () => {
      mockJwtDecode.mockReturnValue(null);

      await expect(repository.decodeIdToken('null-token')).rejects.toThrow(UnauthorizedError);
      await expect(repository.decodeIdToken('null-token')).rejects.toThrow('Invalid ID token');
    });
  });

  describe('createAuthExternalUser', () => {
    const mockPayload: Oauth2CreatePayload = {
      email: 'test@example.com',
      password: 'test-password',
      firstName: 'John',
      lastName: 'Doe',
    };

    const mockApiResponse = {
      user: {
        id: 'test-user-id',
      },
    };

    it('should successfully create external auth user', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: vi.fn().mockResolvedValue(mockApiResponse),
      } as unknown as Response);

      const result = await repository.createAuthExternalUser(mockPayload);

      expect(mockFetch).toHaveBeenCalledWith(
        'https://test-auth.example.com/api/user',
        {
          method: 'POST',
          headers: {
            'Authorization': 'test-api-key',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            user: {
              email: 'test@example.com',
              password: 'test-password',
              firstName: 'John',
              lastName: 'Doe',
              passwordChangeRequired: true,
            },
            registration: {
              applicationId: 'test-client-id',
              verified: true,
            },
            sendSetPasswordEmail: false,
          }),
        }
      );

      expect(result).toEqual({
        authId: 'test-user-id',
        email: 'test@example.com',
      });
    });

    it('should throw UnauthorizedError when API key is not configured', async () => {
      mockConfig.apiKey = '';

      await expect(repository.createAuthExternalUser(mockPayload)).rejects.toThrow(UnauthorizedError);
      await expect(repository.createAuthExternalUser(mockPayload)).rejects.toThrow('API key is not configured or is invalid');
    });

    it('should throw UnauthorizedError when API key is not a string', async () => {
      mockConfig.apiKey = null;

      await expect(repository.createAuthExternalUser(mockPayload)).rejects.toThrow(UnauthorizedError);
      await expect(repository.createAuthExternalUser(mockPayload)).rejects.toThrow('API key is not configured or is invalid');
    });

    it('should throw UnauthorizedError when API key is whitespace only', async () => {
      mockConfig.apiKey = '   ';

      await expect(repository.createAuthExternalUser(mockPayload)).rejects.toThrow(UnauthorizedError);
      await expect(repository.createAuthExternalUser(mockPayload)).rejects.toThrow('API key is not configured or is invalid');
    });

    it('should throw UnauthorizedError when fetch request fails', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 400,
      } as unknown as Response);

      await expect(repository.createAuthExternalUser(mockPayload)).rejects.toThrow(UnauthorizedError);
      await expect(repository.createAuthExternalUser(mockPayload)).rejects.toThrow('Failed to create external auth user');
    });

    it('should handle fetch error response', async () => {
      const fetchError = new Error('Network error');
      mockFetch.mockRejectedValue(fetchError);

      await expect(repository.createAuthExternalUser(mockPayload)).rejects.toThrow(UnauthorizedError);
      await expect(repository.createAuthExternalUser(mockPayload)).rejects.toThrow('Failed to create external auth user');
    });
  });

  describe('error handling and logging', () => {
    let consoleSpy: any;

    beforeEach(() => {
      consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {
        // Mock implementation to suppress console errors in tests
      });
    });

    it('should log errors in exchangeCodeForTokens', async () => {
      const fetchError = new Error('Network error');
      mockFetch.mockRejectedValue(fetchError);

      try {
        await repository.exchangeCodeForTokens('test-code');
      } catch {
        // Expected to throw
      }

      expect(consoleSpy).toHaveBeenCalledWith('Error retrieving user info:', fetchError);
    });

    it('should log errors in decodeIdToken', async () => {
      const decodeError = new Error('Decode error');
      mockJwtDecode.mockImplementation(() => {
        throw decodeError;
      });

      try {
        await repository.decodeIdToken('invalid-token');
      } catch {
        // Expected to throw
      }

      expect(consoleSpy).toHaveBeenCalledWith('Error decoding ID token:', decodeError);
    });

    it('should log errors in createAuthExternalUser', async () => {
      const fetchError = new Error('API error');
      mockFetch.mockRejectedValue(fetchError);

      try {
        await repository.createAuthExternalUser({
          email: 'test@example.com',
          password: 'password',
          firstName: 'John',
          lastName: 'Doe',
        });
      } catch {
        // Expected to throw
      }

      expect(consoleSpy).toHaveBeenCalledWith('Error creating external auth user:', fetchError);
      expect(consoleSpy).toHaveBeenCalledWith('Error retrieving user info:', fetchError);
    });
  });
});
