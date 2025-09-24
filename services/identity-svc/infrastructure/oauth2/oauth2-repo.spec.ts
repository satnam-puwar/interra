import { describe, it, expect, beforeEach, vi, type Mock } from 'vitest';
import jwt from 'jsonwebtoken';
import { ExternalAuthRepository } from './oauth2-repo';
import { getExternalauthConfig } from './oauth2-config';
import { UnauthorizedError } from '@intterra/errors';
import type { Oauth2CreatePayload, Oauth2Data } from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';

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
      loginNotificationTemplateId: 'login-template-id',
      magicLoginTemplateId: 'magic-template-id',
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
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: vi.fn().mockResolvedValue(mockTokenResponse),
        } as unknown as Response) // token response
        .mockResolvedValueOnce({
          ok: true,
          text: vi.fn().mockResolvedValue(''),
          json: vi.fn(),
        } as unknown as Response); // email send response

      const result = await repository.exchangeCodeForTokens('code');

      expect(mockFetch).toHaveBeenCalledWith(
        'https://test-auth.example.com/oauth2/token',
        expect.objectContaining({
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: expect.stringContaining('grant_type=authorization_code'),
        }),
      );
      expect(mockFetch).toHaveBeenCalledWith(
        'https://test-auth.example.com/api/email/send/login-template-id',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({ Authorization: 'test-api-key' }),
        }),
      );
      expect(result).toEqual({
        accessToken: 'test-access-token',
        idToken: 'test-id-token',
        scope: 'openid email profile',
        userId: 'test-user-id',
        tokenType: 'Bearer',
      });
    });

    it('should send login notification with empty userIds when userId missing', async () => {
      const respNoUser = { ...mockTokenResponse, userId: '   ' };
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: vi.fn().mockResolvedValue(respNoUser),
        } as unknown as Response)
        .mockResolvedValueOnce({
          ok: true,
          text: vi.fn().mockResolvedValue(''),
          json: vi.fn(),
        } as unknown as Response);

      await repository.exchangeCodeForTokens('code2');
      const [, emailCall] = mockFetch.mock.calls; // second call is email send
      const body = JSON.parse(emailCall[1].body as string);
      expect(body.userIds).toEqual([]);
    });

    it('should throw UnauthorizedError when email send fails', async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: vi.fn().mockResolvedValue(mockTokenResponse),
        } as unknown as Response)
        .mockResolvedValueOnce({
          ok: false,
          status: 500,
          text: vi.fn().mockResolvedValue('server error'),
        } as unknown as Response);

      await expect(repository.exchangeCodeForTokens('code3')).rejects.toThrow(UnauthorizedError);
      await expect(repository.exchangeCodeForTokens('code3')).rejects.toThrow(
        'Failed to exchange code for tokens',
      );
    });

    it('should throw UnauthorizedError when fetch returns non-ok', async () => {
      mockFetch.mockResolvedValueOnce({ ok: false, status: 400 } as unknown as Response);

      await expect(repository.exchangeCodeForTokens('bad')).rejects.toThrow(UnauthorizedError);
      await expect(repository.exchangeCodeForTokens('bad')).rejects.toThrow(
        'Failed to exchange code for tokens',
      );
    });

    it('should throw UnauthorizedError when fetch throws', async () => {
      mockFetch.mockRejectedValue(new Error('Network error'));

      await expect(repository.exchangeCodeForTokens('err')).rejects.toThrow(UnauthorizedError);
      await expect(repository.exchangeCodeForTokens('err')).rejects.toThrow(
        'Failed to exchange code for tokens',
      );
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
      await expect(repository.decodeIdToken('tok')).rejects.toThrow(UnauthorizedError);
      await expect(repository.decodeIdToken('tok')).rejects.toThrow('Invalid ID token');
    });

    it('should throw UnauthorizedError when decode throws', async () => {
      mockJwtDecode.mockImplementation(() => {
        throw new Error('bad');
      });
      await expect(repository.decodeIdToken('tok')).rejects.toThrow(UnauthorizedError);
      await expect(repository.decodeIdToken('tok')).rejects.toThrow('Invalid ID token');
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

    it('should throw when API key invalid', () => {
      mockGetConfig.mockReturnValue({ ...mockConfig, apiKey: '   ' });
      expect(() => new ExternalAuthRepository()).toThrow(UnauthorizedError);
      expect(() => new ExternalAuthRepository()).toThrow('API key is not configured or is invalid');
    });

    it('should throw when fetch returns non-ok', async () => {
      mockFetch.mockResolvedValue({ ok: false, status: 400 } as unknown as Response);
      await expect(repository.createAuthExternalUser(payload)).rejects.toThrow(UnauthorizedError);
      await expect(repository.createAuthExternalUser(payload)).rejects.toThrow(
        'Failed to create external auth user',
      );
    });

    it('should throw when fetch throws', async () => {
      mockFetch.mockRejectedValue(new Error('Network'));
      await expect(repository.createAuthExternalUser(payload)).rejects.toThrow(UnauthorizedError);
      await expect(repository.createAuthExternalUser(payload)).rejects.toThrow(
        'Failed to create external auth user',
      );
    });
  });

  describe('updateAuthExternalUserEmail', () => {
    const authId = new UUID();
    const newEmail = 'updated@example.com';

    it('should successfully update user email', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
      } as unknown as Response);

      await expect(
        repository.updateAuthExternalUserEmail(authId, newEmail),
      ).resolves.toBeUndefined();

      expect(mockFetch).toHaveBeenCalledWith(
        `https://test-auth.example.com/api/user/${authId.attributes.value}`,
        expect.objectContaining({
          method: 'PUT',
          headers: {
            Authorization: 'test-api-key',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            user: {
              email: newEmail,
            },
          }),
        }),
      );
    });

    it('should throw UnauthorizedError when API key is not configured', () => {
      mockGetConfig.mockReturnValue({ ...mockConfig, apiKey: undefined });

      expect(() => new ExternalAuthRepository()).toThrow(UnauthorizedError);
      expect(() => new ExternalAuthRepository()).toThrow('API key is not configured or is invalid');

      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedError when API key is empty string', () => {
      mockGetConfig.mockReturnValue({ ...mockConfig, apiKey: '' });

      expect(() => new ExternalAuthRepository()).toThrow(UnauthorizedError);
      expect(() => new ExternalAuthRepository()).toThrow('API key is not configured or is invalid');

      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedError when API key is whitespace only', () => {
      mockGetConfig.mockReturnValue({ ...mockConfig, apiKey: '   ' });

      expect(() => new ExternalAuthRepository()).toThrow(UnauthorizedError);
      expect(() => new ExternalAuthRepository()).toThrow('API key is not configured or is invalid');

      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedError when API key is not a string', () => {
      mockGetConfig.mockReturnValue({ ...mockConfig, apiKey: 12345 });

      expect(() => new ExternalAuthRepository()).toThrow(UnauthorizedError);
      expect(() => new ExternalAuthRepository()).toThrow('API key is not configured or is invalid');

      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedError when fetch returns non-ok status', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 400,
      } as unknown as Response);

      await expect(repository.updateAuthExternalUserEmail(authId, newEmail)).rejects.toThrow(
        UnauthorizedError,
      );
      await expect(repository.updateAuthExternalUserEmail(authId, newEmail)).rejects.toThrow(
        'Failed to update external auth user email',
      );

      expect(mockFetch).toHaveBeenCalledWith(
        `https://test-auth.example.com/api/user/${authId.attributes.value}`,
        expect.any(Object),
      );
    });

    it('should throw UnauthorizedError when fetch throws network error', async () => {
      mockFetch.mockRejectedValue(new Error('Network connection failed'));

      await expect(repository.updateAuthExternalUserEmail(authId, newEmail)).rejects.toThrow(
        UnauthorizedError,
      );
      await expect(repository.updateAuthExternalUserEmail(authId, newEmail)).rejects.toThrow(
        'Failed to update external auth user email',
      );

      expect(mockFetch).toHaveBeenCalledWith(
        `https://test-auth.example.com/api/user/${authId.attributes.value}`,
        expect.any(Object),
      );
    });

    it('should handle different HTTP error statuses', async () => {
      const errorStatuses = [401, 403, 404, 500, 502, 503];

      // Clear previous calls to get accurate count for this test
      mockFetch.mockClear();

      for (const status of errorStatuses) {
        mockFetch.mockResolvedValue({ ok: false, status } as unknown as Response);
        const p = repository.updateAuthExternalUserEmail(authId, newEmail);
        await expect(p).rejects.toThrow(UnauthorizedError);
        await expect(p).rejects.toThrow('Failed to update external auth user email');
      }
      expect(mockFetch).toHaveBeenCalledTimes(errorStatuses.length);
    });

    it('should use correct URL with authId value', async () => {
      const specificAuthId = new UUID();
      mockFetch.mockResolvedValue({
        ok: true,
      } as unknown as Response);

      await repository.updateAuthExternalUserEmail(specificAuthId, 'test@example.com');

      expect(mockFetch).toHaveBeenCalledWith(
        `https://test-auth.example.com/api/user/${specificAuthId.attributes.value}`,
        expect.any(Object),
      );
    });

    it('should handle different email formats correctly', async () => {
      const emails = [
        'simple@example.com',
        'user.name+tag@example.com',
        'user@sub.domain.example.com',
        'user123@example-domain.co.uk',
      ];

      // Clear previous calls to get accurate count for this test
      mockFetch.mockClear();
      mockFetch.mockResolvedValue({
        ok: true,
      } as unknown as Response);

      for (const email of emails) {
        await repository.updateAuthExternalUserEmail(authId, email);

        expect(mockFetch).toHaveBeenCalledWith(
          expect.any(String),
          expect.objectContaining({
            body: JSON.stringify({
              user: {
                email: email,
              },
            }),
          }),
        );
      }

      expect(mockFetch).toHaveBeenCalledTimes(emails.length);
    });

    it('should handle empty email string', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
      } as unknown as Response);

      await repository.updateAuthExternalUserEmail(authId, '');

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          body: JSON.stringify({
            user: {
              email: '',
            },
          }),
        }),
      );
    });

    it('should include correct headers in request', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
      } as unknown as Response);

      await repository.updateAuthExternalUserEmail(authId, newEmail);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          method: 'PUT',
          headers: {
            Authorization: mockConfig.apiKey,
            'Content-Type': 'application/json',
          },
        }),
      );
    });

    it('should use PUT method for update operation', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
      } as unknown as Response);

      await repository.updateAuthExternalUserEmail(authId, newEmail);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          method: 'PUT',
        }),
      );
    });

    it('should return void (undefined) on successful update', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
      } as unknown as Response);

      const result = await repository.updateAuthExternalUserEmail(authId, newEmail);

      expect(result).toBeUndefined();
    });
  });

  describe('deleteAuthExternalUser', () => {
    const authId = new UUID();

    it('should successfully delete user', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
      } as unknown as Response);

      await expect(repository.deleteAuthExternalUser(authId)).resolves.toBeUndefined();

      expect(mockFetch).toHaveBeenCalledWith(
        `https://test-auth.example.com/api/user/${authId.attributes.value}?hardDelete=true`,
        expect.objectContaining({
          method: 'DELETE',
          headers: {
            Authorization: 'test-api-key',
            'Content-Type': 'application/json',
          },
        }),
      );
    });

    it('should throw UnauthorizedError when API key is not configured', () => {
      mockGetConfig.mockReturnValue({ ...mockConfig, apiKey: undefined });

      expect(() => new ExternalAuthRepository()).toThrow(UnauthorizedError);
      expect(() => new ExternalAuthRepository()).toThrow('API key is not configured or is invalid');

      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedError when API key is empty string', () => {
      mockGetConfig.mockReturnValue({ ...mockConfig, apiKey: '' });

      expect(() => new ExternalAuthRepository()).toThrow(UnauthorizedError);
      expect(() => new ExternalAuthRepository()).toThrow('API key is not configured or is invalid');

      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedError when API key is whitespace only', () => {
      mockGetConfig.mockReturnValue({ ...mockConfig, apiKey: '   ' });

      expect(() => new ExternalAuthRepository()).toThrow(UnauthorizedError);
      expect(() => new ExternalAuthRepository()).toThrow('API key is not configured or is invalid');

      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedError when API key is not a string', () => {
      mockGetConfig.mockReturnValue({ ...mockConfig, apiKey: 12345 });

      expect(() => new ExternalAuthRepository()).toThrow(UnauthorizedError);
      expect(() => new ExternalAuthRepository()).toThrow('API key is not configured or is invalid');

      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should throw UnauthorizedError when fetch returns non-ok status', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 400,
      } as unknown as Response);

      await expect(repository.deleteAuthExternalUser(authId)).rejects.toThrow(UnauthorizedError);
      await expect(repository.deleteAuthExternalUser(authId)).rejects.toThrow(
        'Failed to delete external auth user',
      );

      expect(mockFetch).toHaveBeenCalledWith(
        `https://test-auth.example.com/api/user/${authId.attributes.value}?hardDelete=true`,
        expect.any(Object),
      );
    });

    it('should throw UnauthorizedError when fetch throws network error', async () => {
      mockFetch.mockRejectedValue(new Error('Network connection failed'));

      await expect(repository.deleteAuthExternalUser(authId)).rejects.toThrow(UnauthorizedError);
      await expect(repository.deleteAuthExternalUser(authId)).rejects.toThrow(
        'Failed to delete external auth user',
      );

      expect(mockFetch).toHaveBeenCalledWith(
        `https://test-auth.example.com/api/user/${authId.attributes.value}?hardDelete=true`,
        expect.any(Object),
      );
    });

    it('should handle different HTTP error statuses', async () => {
      const errorStatuses = [401, 403, 404, 500, 502, 503];

      // Clear previous calls to get accurate count for this test
      mockFetch.mockClear();

      for (const status of errorStatuses) {
        mockFetch.mockResolvedValue({
          ok: false,
          status,
        } as unknown as Response);

        await expect(repository.deleteAuthExternalUser(authId)).rejects.toThrow(UnauthorizedError);
        await expect(repository.deleteAuthExternalUser(authId)).rejects.toThrow(
          'Failed to delete external auth user',
        );
      }

      // Each loop iteration makes 2 calls (one for each expect)
      expect(mockFetch).toHaveBeenCalledTimes(errorStatuses.length * 2);
    });

    it('should use correct URL with authId value and hardDelete parameter', async () => {
      const specificAuthId = new UUID();
      mockFetch.mockResolvedValue({
        ok: true,
      } as unknown as Response);

      await repository.deleteAuthExternalUser(specificAuthId);

      expect(mockFetch).toHaveBeenCalledWith(
        `https://test-auth.example.com/api/user/${specificAuthId.attributes.value}?hardDelete=true`,
        expect.any(Object),
      );
    });

    it('should include correct headers in request', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
      } as unknown as Response);

      await repository.deleteAuthExternalUser(authId);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          method: 'DELETE',
          headers: {
            Authorization: mockConfig.apiKey,
            'Content-Type': 'application/json',
          },
        }),
      );
    });

    it('should use DELETE method for delete operation', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
      } as unknown as Response);

      await repository.deleteAuthExternalUser(authId);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          method: 'DELETE',
        }),
      );
    });

    it('should return void (undefined) on successful deletion', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
      } as unknown as Response);

      const result = await repository.deleteAuthExternalUser(authId);

      expect(result).toBeUndefined();
    });

    it('should include hardDelete=true query parameter', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
      } as unknown as Response);

      await repository.deleteAuthExternalUser(authId);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('hardDelete=true'),
        expect.any(Object),
      );
    });
  });

  describe('error scenarios', () => {
    it('exchangeCodeForTokens should throw UnauthorizedError', async () => {
      mockFetch.mockRejectedValue(new Error('fail'));
      await expect(repository.exchangeCodeForTokens('x')).rejects.toThrow(UnauthorizedError);
      await expect(repository.exchangeCodeForTokens('x')).rejects.toThrow(
        'Failed to exchange code for tokens',
      );
    });

    it('decodeIdToken should throw UnauthorizedError on decode error', async () => {
      mockJwtDecode.mockImplementation(() => {
        throw new Error('bad');
      });
      await expect(repository.decodeIdToken('tok')).rejects.toThrow(UnauthorizedError);
      await expect(repository.decodeIdToken('tok')).rejects.toThrow('Invalid ID token');
    });

    it('createAuthExternalUser should throw UnauthorizedError on network error', async () => {
      mockFetch.mockRejectedValue(new Error('err'));
      const p: any = { email: 'a@b', password: 'pw', firstName: 'J', lastName: 'D' };
      await expect(repository.createAuthExternalUser(p)).rejects.toThrow(UnauthorizedError);
      await expect(repository.createAuthExternalUser(p)).rejects.toThrow(
        'Failed to create external auth user',
      );
    });

    it('deleteAuthExternalUser should throw UnauthorizedError on network error', async () => {
      mockFetch.mockRejectedValue(new Error('Network error'));
      const authId = new UUID();
      await expect(repository.deleteAuthExternalUser(authId)).rejects.toThrow(UnauthorizedError);
      await expect(repository.deleteAuthExternalUser(authId)).rejects.toThrow(
        'Failed to delete external auth user',
      );
    });
  });

  describe('createAuthExternalStaff', () => {
    const payload: Oauth2CreatePayload = {
      email: 'staff@example.com',
      password: 'pw',
      firstName: 'Staff',
      lastName: 'User',
    };

    it('should use existing user if found and send magic email', async () => {
      mockFetch
        // search existing user
        .mockResolvedValueOnce({
          ok: true,
          json: vi.fn().mockResolvedValue({ user: { id: 'existing-user-id' } }),
        } as unknown as Response)
        // email send
        .mockResolvedValueOnce({
          ok: true,
          text: vi.fn().mockResolvedValue(''),
        } as unknown as Response);

      const res = await repository.createAuthExternalStaff(payload);
      expect(res).toEqual({ authId: 'existing-user-id', email: payload.email });
      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(mockFetch).toHaveBeenCalledWith(
        'https://test-auth.example.com/api/email/send/magic-template-id',
        expect.objectContaining({ method: 'POST' }),
      );
    });

    it('should create user when not found then send magic email', async () => {
      mockFetch
        // search returns no user
        .mockResolvedValueOnce({
          ok: true,
          json: vi.fn().mockResolvedValue({}),
        } as unknown as Response)
        // create user
        .mockResolvedValueOnce({
          ok: true,
          json: vi.fn().mockResolvedValue({ user: { id: 'new-user-id' } }),
          text: vi.fn(),
        } as unknown as Response)
        // email send
        .mockResolvedValueOnce({
          ok: true,
          text: vi.fn().mockResolvedValue(''),
        } as unknown as Response);

      const res = await repository.createAuthExternalStaff(payload);
      expect(res).toEqual({ authId: 'new-user-id', email: payload.email });
      expect(mockFetch).toHaveBeenNthCalledWith(
        2,
        'https://test-auth.example.com/api/user',
        expect.objectContaining({ method: 'POST' }),
      );
      expect(mockFetch).toHaveBeenNthCalledWith(
        3,
        'https://test-auth.example.com/api/email/send/magic-template-id',
        expect.objectContaining({ method: 'POST' }),
      );
    });

    it('should throw when create user fails', async () => {
      mockFetch
        // search returns no user
        .mockResolvedValueOnce({
          ok: true,
          json: vi.fn().mockResolvedValue({}),
        } as unknown as Response)
        // create user non-ok
        .mockResolvedValueOnce({
          ok: false,
          status: 400,
          text: vi.fn().mockResolvedValue('bad create'),
        } as unknown as Response);

      await expect(repository.createAuthExternalStaff(payload)).rejects.toThrow(UnauthorizedError);
      await expect(repository.createAuthExternalStaff(payload)).rejects.toThrow(
        'Failed to create or send magic link to user',
      );
    });

    it('should throw when email send fails', async () => {
      mockFetch
        // search returns no user
        .mockResolvedValueOnce({
          ok: true,
          json: vi.fn().mockResolvedValue({}),
        } as unknown as Response)
        // create user success
        .mockResolvedValueOnce({
          ok: true,
          json: vi.fn().mockResolvedValue({ user: { id: 'new-user-id' } }),
          text: vi.fn(),
        } as unknown as Response)
        // email send non-ok
        .mockResolvedValueOnce({
          ok: false,
          status: 500,
          text: vi.fn().mockResolvedValue('email error'),
        } as unknown as Response);

      await expect(repository.createAuthExternalStaff(payload)).rejects.toThrow(UnauthorizedError);
      await expect(repository.createAuthExternalStaff(payload)).rejects.toThrow(
        'Failed to create or send magic link to user',
      );
    });

    it('should throw when resulting user id is blank', async () => {
      mockFetch
        // search returns no user
        .mockResolvedValueOnce({
          ok: true,
          json: vi.fn().mockResolvedValue({}),
        } as unknown as Response)
        // create user returns blank id
        .mockResolvedValueOnce({
          ok: true,
          json: vi.fn().mockResolvedValue({ user: { id: '   ' } }),
          text: vi.fn(),
        } as unknown as Response);

      await expect(repository.createAuthExternalStaff(payload)).rejects.toThrow(UnauthorizedError);
      await expect(repository.createAuthExternalStaff(payload)).rejects.toThrow(
        'Failed to create or send magic link to user',
      );
    });

    it('should throw when API key invalid', () => {
      mockGetConfig.mockReturnValue({ ...mockConfig, apiKey: '  ' });
      expect(() => new ExternalAuthRepository()).toThrow(UnauthorizedError);
    });
  });
});
