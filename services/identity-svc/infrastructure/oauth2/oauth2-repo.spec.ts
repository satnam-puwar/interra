import { describe, it, expect, beforeEach, vi, type Mock } from 'vitest';
import jwt from 'jsonwebtoken';
import { ExternalAuthRepository } from './oauth2-repo';
import { getExternalauthConfig } from './oauth2-config';
import { UnauthorizedError } from '@intterra/errors';
import type { Oauth2CreatePayload, Oauth2Data } from '@domain/interfaces';

const mockFetch = vi.fn();
global.fetch = mockFetch;

vi.mock('jsonwebtoken', () => ({
  default: {
    decode: vi.fn(),
  },
}));

vi.mock('./oauth2-config', () => ({
  getExternalauthConfig: vi.fn(),
}));

describe('ExternalAuthRepository', () => {
  let repository: ExternalAuthRepository;
  let mockJwtDecode: Mock;
  let mockGetConfig: Mock;
  let mockConfig: any;

  beforeEach(() => {
    vi.clearAllMocks();
    mockJwtDecode = vi.mocked(jwt.decode);
    mockGetConfig = vi.mocked(getExternalauthConfig);
    mockConfig = {
      baseUrl: 'https://test-auth.example.com',
      clientId: 'test-client-id',
      clientSecret: 'test-client-secret',
      redirectUri: 'http://localhost:3000/callback',
      apiKey: 'test-api-key',
    };
    mockGetConfig.mockReturnValue(mockConfig);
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
        authUrl:
          'https://test-auth.example.com/oauth2/authorize?client_id=test-client-id&redirect_uri=http%3A%2F%2Flocalhost%3A3000%2Fcallback&response_type=code&scope=openid+email+profile&state=test-state-123',
      });
    });

    it('should handle empty redirect URI', async () => {
      mockConfig.redirectUri = '';
      const result = await repository.getAuthUrl('state');
      expect(result.authUrl).toContain('redirect_uri=');
    });

    it('should handle null redirect URI', async () => {
      // @ts-ignore
      mockConfig.redirectUri = null;
      const result = await repository.getAuthUrl('state');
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
      mockFetch.mockResolvedValue({
        ok: true,
        json: vi.fn().mockResolvedValue(mockTokenResponse),
      } as unknown as Response);

      const result = await repository.exchangeCodeForTokens('code');

      expect(mockFetch).toHaveBeenCalledWith(
        'https://test-auth.example.com/oauth2/token',
        expect.objectContaining({
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: expect.stringContaining('grant_type=authorization_code'),
        })
      );
      expect(result).toEqual({
        accessToken: 'test-access-token',
        idToken: 'test-id-token',
        scope: 'openid email profile',
        userId: 'test-user-id',
        tokenType: 'Bearer',
      });
    });

    it('should throw UnauthorizedError when fetch returns non-ok', async () => {
      mockFetch.mockResolvedValue({ ok: false, status: 400 } as unknown as Response);

      await expect(repository.exchangeCodeForTokens('bad'))
        .rejects.toThrow(UnauthorizedError);
      await expect(repository.exchangeCodeForTokens('bad'))
        .rejects.toThrow('Failed to exchange code for tokens');
    });

    it('should throw UnauthorizedError when fetch throws', async () => {
      mockFetch.mockRejectedValue(new Error('Network error'));

      await expect(repository.exchangeCodeForTokens('err'))
        .rejects.toThrow(UnauthorizedError);
      await expect(repository.exchangeCodeForTokens('err'))
        .rejects.toThrow('Failed to exchange code for tokens');
    });
  });

  describe('decodeIdToken', () => {
    it('should successfully decode valid ID token', async () => {
      const payload: Oauth2Data = {
        sub: 'sub',
        email: 'a@b.com',
        emailVerified: true,
        iat: 1,
        exp: 2,
        iss: 'iss',
        aud: 'aud',
      };
      mockJwtDecode.mockReturnValue(payload);
      await expect(repository.decodeIdToken('tok')).resolves.toEqual(payload);
      expect(mockJwtDecode).toHaveBeenCalledWith('tok');
    });

    it('should throw UnauthorizedError for missing sub claim', async () => {
      mockJwtDecode.mockReturnValue({ email: 'no-sub' });
      await expect(repository.decodeIdToken('tok'))
        .rejects.toThrow(UnauthorizedError);
      await expect(repository.decodeIdToken('tok'))
        .rejects.toThrow('Invalid ID token');
    });

    it('should throw UnauthorizedError when decode throws', async () => {
      mockJwtDecode.mockImplementation(() => { throw new Error('bad'); });
      await expect(repository.decodeIdToken('tok'))
        .rejects.toThrow(UnauthorizedError);
      await expect(repository.decodeIdToken('tok'))
        .rejects.toThrow('Invalid ID token');
    });
  });

  describe('createAuthExternalUser', () => {
    const payload: Oauth2CreatePayload = {
      email: 'test@example.com',
      password: 'pw',
      firstName: 'J',
      lastName: 'D',
    };
    const apiRes = { user: { id: 'u1' } };

    it('should create external user successfully', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: vi.fn().mockResolvedValue(apiRes),
      } as unknown as Response);

      const res = await repository.createAuthExternalUser(payload);
      expect(res).toEqual({ authId: 'u1', email: 'test@example.com' });
    });

    it('should throw when API key invalid', async () => {
      mockConfig.apiKey = '   ';
      await expect(repository.createAuthExternalUser(payload))
        .rejects.toThrow(UnauthorizedError);
      await expect(repository.createAuthExternalUser(payload))
        .rejects.toThrow('API key is not configured or is invalid');
    });

    it('should throw when fetch returns non-ok', async () => {
      mockFetch.mockResolvedValue({ ok: false, status: 400 } as unknown as Response);
      await expect(repository.createAuthExternalUser(payload))
        .rejects.toThrow(UnauthorizedError);
      await expect(repository.createAuthExternalUser(payload))
        .rejects.toThrow('Failed to create external auth user');
    });

    it('should throw when fetch throws', async () => {
      mockFetch.mockRejectedValue(new Error('Network'));
      await expect(repository.createAuthExternalUser(payload))
        .rejects.toThrow(UnauthorizedError);
      await expect(repository.createAuthExternalUser(payload))
        .rejects.toThrow('Failed to create external auth user');
    });
  });

  describe('error scenarios', () => {
    it('exchangeCodeForTokens should throw UnauthorizedError', async () => {
      mockFetch.mockRejectedValue(new Error('fail'));
      await expect(repository.exchangeCodeForTokens('x'))
        .rejects.toThrow(UnauthorizedError);
      await expect(repository.exchangeCodeForTokens('x'))
        .rejects.toThrow('Failed to exchange code for tokens');
    });

    it('decodeIdToken should throw UnauthorizedError on decode error', async () => {
      mockJwtDecode.mockImplementation(() => { throw new Error('bad'); });
      await expect(repository.decodeIdToken('tok'))
        .rejects.toThrow(UnauthorizedError);
      await expect(repository.decodeIdToken('tok'))
        .rejects.toThrow('Invalid ID token');
    });

    it('createAuthExternalUser should throw UnauthorizedError on network error', async () => {
      mockFetch.mockRejectedValue(new Error('err'));
      const p: any = { email: 'a@b', password: 'pw', firstName: 'J', lastName: 'D' };
      await expect(repository.createAuthExternalUser(p))
        .rejects.toThrow(UnauthorizedError);
      await expect(repository.createAuthExternalUser(p))
        .rejects.toThrow('Failed to create external auth user');
    });
  });
});
