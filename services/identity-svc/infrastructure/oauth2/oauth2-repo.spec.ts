import { describe, it, expect, beforeEach, vi, type Mock } from 'vitest';
import jwt from 'jsonwebtoken';
import { ExternalAuthRepository } from './oauth2-repo';
import { getExternalauthConfig } from './oauth2-config';
import { UnauthorizedError, BadValueError, UnprocessableEntityError, ConfigurationError } from '@intterra/errors';
import type { Oauth2CreatePayload, Oauth2Data, ForgetPasswordPayload } from '@domain/interfaces';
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
      superKey: 'test-super-key',
      // new config values used by createAuthExternalStaff and sendForgotPasswordUrl
      magicLoginTemplateId: 'tmpl-123',
      passwordResetTemplateId: 'pr-tpl-123',
      passwordChangeTemplateId: 'pwd-change-tpl-123',
      loginNotificationTemplateId: 'login-template-id',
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

    it('should succeed and log warning when login email send fails', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {
        // suppressed in test
      });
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

      const result = await repository.exchangeCodeForTokens('code3');
      expect(result).toEqual({
        accessToken: 'test-access-token',
        idToken: 'test-id-token',
        scope: 'openid email profile',
        userId: 'test-user-id',
        tokenType: 'Bearer',
      });
      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(warnSpy).toHaveBeenCalled();
      warnSpy.mockRestore();
    });

    it('should throw UnauthorizedError when fetch returns non-ok', async () => {
      mockFetch.mockClear();
      mockFetch.mockResolvedValueOnce({ ok: false, status: 400 } as unknown as Response);

      await expect(repository.exchangeCodeForTokens('bad')).rejects.toThrow(UnauthorizedError);
      await expect(repository.exchangeCodeForTokens('bad')).rejects.toThrow('Failed to exchange code for tokens');
    });

    it('should throw UnauthorizedError when fetch throws', async () => {
      mockFetch.mockRejectedValue(new Error('Network error'));

      await expect(repository.exchangeCodeForTokens('err')).rejects.toThrow(UnauthorizedError);
      await expect(repository.exchangeCodeForTokens('err')).rejects.toThrow('Failed to exchange code for tokens');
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
      tenantId: new UUID(),
    };
    const apiRes = { user: { id: new UUID().attributes.value } };

    it('should create external user successfully', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: vi.fn().mockResolvedValue(apiRes),
      } as unknown as Response);

      const res = await repository.createAuthExternalUser(payload);
      expect(res.email).toBe(payload.email);
      expect(res.authId).toBeDefined();
      expect(res.authId.attributes.value).toBe(apiRes.user.id);

      expect(mockFetch).toHaveBeenCalledWith(
        'https://test-auth.example.com/api/user',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'test-super-key',
            'Content-Type': 'application/json',
            'X-FusionAuth-TenantId': payload.tenantId.attributes.value,
          }),
        }),
      );

      // Assert body shape
      const [, options] = mockFetch.mock.calls[0] as any;
      const body = JSON.parse(options.body);
      expect(body.user).toEqual(
        expect.objectContaining({
          email: 'test@example.com',
          firstName: 'J',
          lastName: 'D',
          password: 'pw',
          passwordChangeRequired: true,
        }),
      );
      expect(body.registration).toEqual(expect.objectContaining({ applicationId: 'test-client-id', verified: true }));
    });

    it('should throw when fetch returns non-ok', async () => {
      mockFetch.mockResolvedValue({ ok: false, status: 400 } as unknown as Response);
      await expect(repository.createAuthExternalUser(payload)).rejects.toThrow(UnauthorizedError);
      await expect(repository.createAuthExternalUser(payload)).rejects.toThrow('Failed to create external auth user');
    });

    it('should throw when fetch throws', async () => {
      mockFetch.mockRejectedValue(new Error('Network'));
      await expect(repository.createAuthExternalUser(payload)).rejects.toThrow(UnauthorizedError);
      await expect(repository.createAuthExternalUser(payload)).rejects.toThrow('Failed to create external auth user');
    });
  });

  describe('createAuthExternalTenant', () => {
    it('creates a tenant and returns id and name', async () => {
      const apiRes = { tenant: { id: new UUID().attributes.value, name: 'Acme' } };
      mockFetch.mockResolvedValue({ ok: true, json: vi.fn().mockResolvedValue(apiRes) } as any);

      try {
        const res = await repository.createExternalTenant('Acme');
        expect(res.tenantId).toBeDefined();
        expect(res.tenantId.attributes.value).toBe(apiRes.tenant.id);
        expect(res.tenantName).toBe('Acme');
      } catch (err) {
        console.error('DEBUG createExternalTenant failure:', err);
        throw err;
      }

      expect(mockFetch).toHaveBeenCalledWith(
        'https://test-auth.example.com/api/tenant',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'test-super-key',
            'Content-Type': 'application/json',
          }),
          body: JSON.stringify({ tenant: { name: 'Acme' } }),
        }),
      );
    });

    it('throws UnauthorizedError when API fails', async () => {
      mockFetch.mockResolvedValue({ ok: false, status: 500 } as any);
      await expect(repository.createExternalTenant('Bad Co')).rejects.toThrow(UnauthorizedError);
      await expect(repository.createExternalTenant('Bad Co')).rejects.toThrow('Failed to create external auth tenant');
    });

    it('throws ConfigurationError when requireUppercase and requireLowercase differ', async () => {
      const invalidPolicy = {
        minLength: 8,
        maxLength: 256,
        requireUppercase: true,
        requireLowercase: false, // Differs from requireUppercase
        requireNumber: false,
        requireSpecialChar: false,
        enforceHistory: false,
        historyCount: null,
        enableMaxAge: false,
        maxAgeDays: null,
        enableMinAge: false,
        minAgeDays: null,
        requireChangeOnFirstLogin: false,
      };

      await expect(repository.createExternalTenant('Test Tenant', invalidPolicy)).rejects.toThrow(ConfigurationError);
      await expect(repository.createExternalTenant('Test Tenant', invalidPolicy)).rejects.toThrow(
        'FusionAuth can only enforce mixed-case passwords',
      );
    });

    it('accepts valid password policy with both uppercase and lowercase required', async () => {
      const apiRes = { tenant: { id: new UUID().attributes.value, name: 'Acme' } };
      mockFetch.mockResolvedValue({ ok: true, json: vi.fn().mockResolvedValue(apiRes) } as any);

      const validPolicy = {
        minLength: 8,
        maxLength: 256,
        requireUppercase: true,
        requireLowercase: true, // Both true is valid
        requireNumber: true,
        requireSpecialChar: false,
        enforceHistory: false,
        historyCount: null,
        enableMaxAge: false,
        maxAgeDays: null,
        enableMinAge: false,
        minAgeDays: null,
        requireChangeOnFirstLogin: false,
      };

      const res = await repository.createExternalTenant('Secure Tenant', validPolicy);
      expect(res.tenantId).toBeDefined();
      expect(res.tenantName).toBe('Acme');
    });

    it('accepts valid password policy with neither uppercase nor lowercase required', async () => {
      const apiRes = { tenant: { id: new UUID().attributes.value, name: 'Acme' } };
      mockFetch.mockResolvedValue({ ok: true, json: vi.fn().mockResolvedValue(apiRes) } as any);

      const validPolicy = {
        minLength: 6,
        maxLength: 256,
        requireUppercase: false,
        requireLowercase: false, // Both false is valid
        requireNumber: false,
        requireSpecialChar: false,
        enforceHistory: false,
        historyCount: null,
        enableMaxAge: false,
        maxAgeDays: null,
        enableMinAge: false,
        minAgeDays: null,
        requireChangeOnFirstLogin: false,
      };

      const res = await repository.createExternalTenant('Simple Tenant', validPolicy);
      expect(res.tenantId).toBeDefined();
      expect(res.tenantName).toBe('Acme');
    });

    it('throws ConfigurationError when enforceHistory is true but historyCount is null', async () => {
      const invalidPolicy = {
        minLength: 8,
        maxLength: 256,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        enforceHistory: true,
        historyCount: null, // Invalid: null when enforceHistory is true
        enableMaxAge: false,
        maxAgeDays: null,
        enableMinAge: false,
        minAgeDays: null,
        requireChangeOnFirstLogin: false,
      };

      await expect(repository.createExternalTenant('Test Tenant', invalidPolicy)).rejects.toThrow(ConfigurationError);
      await expect(repository.createExternalTenant('Test Tenant', invalidPolicy)).rejects.toThrow(
        'historyCount must be specified when enforceHistory is true',
      );
    });

    it('throws ConfigurationError when enforceHistory is true but historyCount is undefined', async () => {
      const invalidPolicy = {
        minLength: 8,
        maxLength: 256,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        enforceHistory: true,
        // historyCount intentionally omitted to test runtime validation
        enableMaxAge: false,
        maxAgeDays: null,
        enableMinAge: false,
        minAgeDays: null,
        requireChangeOnFirstLogin: false,
      } as any; // Use 'as any' to bypass TypeScript check and test runtime validation

      await expect(repository.createExternalTenant('Test Tenant', invalidPolicy)).rejects.toThrow(ConfigurationError);
      await expect(repository.createExternalTenant('Test Tenant', invalidPolicy)).rejects.toThrow(
        'historyCount must be specified when enforceHistory is true',
      );
    });

    it('accepts valid password policy with enforceHistory true and valid historyCount', async () => {
      const apiRes = { tenant: { id: new UUID().attributes.value, name: 'Acme' } };
      mockFetch.mockResolvedValue({ ok: true, json: vi.fn().mockResolvedValue(apiRes) } as any);

      const validPolicy = {
        minLength: 8,
        maxLength: 256,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        enforceHistory: true,
        historyCount: 5, // Valid: has a positive count
        enableMaxAge: false,
        maxAgeDays: null,
        enableMinAge: false,
        minAgeDays: null,
        requireChangeOnFirstLogin: false,
      };

      const res = await repository.createExternalTenant('History Tenant', validPolicy);
      expect(res.tenantId).toBeDefined();
      expect(res.tenantName).toBe('Acme');
    });

    it('throws ConfigurationError when enableMaxAge is true but maxAgeDays is null', async () => {
      const invalidPolicy = {
        minLength: 8,
        maxLength: 256,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        enforceHistory: false,
        historyCount: null,
        enableMaxAge: true,
        maxAgeDays: null, // Invalid: enabled but null
        enableMinAge: false,
        minAgeDays: null,
        requireChangeOnFirstLogin: false,
      };

      await expect(repository.createExternalTenant('Test Tenant', invalidPolicy)).rejects.toThrow(ConfigurationError);
      await expect(repository.createExternalTenant('Test Tenant', invalidPolicy)).rejects.toThrow(
        'maxAgeDays must be a positive number when enableMaxAge is true',
      );
    });

    it('throws ConfigurationError when enableMaxAge is true but maxAgeDays is 0', async () => {
      const invalidPolicy = {
        minLength: 8,
        maxLength: 256,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        enforceHistory: false,
        historyCount: null,
        enableMaxAge: true,
        maxAgeDays: 0, // Invalid: cannot be 0
        enableMinAge: false,
        minAgeDays: null,
        requireChangeOnFirstLogin: false,
      };

      await expect(repository.createExternalTenant('Test Tenant', invalidPolicy)).rejects.toThrow(ConfigurationError);
      await expect(repository.createExternalTenant('Test Tenant', invalidPolicy)).rejects.toThrow(
        'maxAgeDays must be a positive number when enableMaxAge is true',
      );
    });

    it('throws ConfigurationError when enableMinAge is true but minAgeDays is null', async () => {
      const invalidPolicy = {
        minLength: 8,
        maxLength: 256,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        enforceHistory: false,
        historyCount: null,
        enableMaxAge: false,
        maxAgeDays: null,
        enableMinAge: true,
        minAgeDays: null, // Invalid: enabled but null
        requireChangeOnFirstLogin: false,
      };

      await expect(repository.createExternalTenant('Test Tenant', invalidPolicy)).rejects.toThrow(ConfigurationError);
      await expect(repository.createExternalTenant('Test Tenant', invalidPolicy)).rejects.toThrow(
        'minAgeDays must be a positive number when enableMinAge is true',
      );
    });

    it('throws ConfigurationError when enableMinAge is true but minAgeDays is 0', async () => {
      const invalidPolicy = {
        minLength: 8,
        maxLength: 256,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        enforceHistory: false,
        historyCount: null,
        enableMaxAge: false,
        maxAgeDays: null,
        enableMinAge: true,
        minAgeDays: 0, // Invalid: cannot be 0
        requireChangeOnFirstLogin: false,
      };

      await expect(repository.createExternalTenant('Test Tenant', invalidPolicy)).rejects.toThrow(ConfigurationError);
      await expect(repository.createExternalTenant('Test Tenant', invalidPolicy)).rejects.toThrow(
        'minAgeDays must be a positive number when enableMinAge is true',
      );
    });

    it('accepts valid password policy with enableMaxAge true and valid maxAgeDays', async () => {
      const apiRes = { tenant: { id: new UUID().attributes.value, name: 'Acme' } };
      mockFetch.mockResolvedValue({ ok: true, json: vi.fn().mockResolvedValue(apiRes) } as any);

      const validPolicy = {
        minLength: 8,
        maxLength: 256,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        enforceHistory: false,
        historyCount: null,
        enableMaxAge: true,
        maxAgeDays: 90, // Valid: positive number
        enableMinAge: false,
        minAgeDays: null,
        requireChangeOnFirstLogin: false,
      };

      const res = await repository.createExternalTenant('MaxAge Tenant', validPolicy);
      expect(res.tenantId).toBeDefined();
      expect(res.tenantName).toBe('Acme');
    });

    it('accepts valid password policy with enableMinAge true and valid minAgeDays', async () => {
      const apiRes = { tenant: { id: new UUID().attributes.value, name: 'Acme' } };
      mockFetch.mockResolvedValue({ ok: true, json: vi.fn().mockResolvedValue(apiRes) } as any);

      const validPolicy = {
        minLength: 8,
        maxLength: 256,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        enforceHistory: false,
        historyCount: null,
        enableMaxAge: false,
        maxAgeDays: null,
        enableMinAge: true,
        minAgeDays: 1, // Valid: positive number
        requireChangeOnFirstLogin: false,
      };

      const res = await repository.createExternalTenant('MinAge Tenant', validPolicy);
      expect(res.tenantId).toBeDefined();
      expect(res.tenantName).toBe('Acme');
    });

    it('accepts valid password policy with both age constraints enabled', async () => {
      const apiRes = { tenant: { id: new UUID().attributes.value, name: 'Acme' } };
      mockFetch.mockResolvedValue({ ok: true, json: vi.fn().mockResolvedValue(apiRes) } as any);

      const validPolicy = {
        minLength: 8,
        maxLength: 256,
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        enforceHistory: false,
        historyCount: null,
        enableMaxAge: true,
        maxAgeDays: 90, // Valid
        enableMinAge: true,
        minAgeDays: 1, // Valid
        requireChangeOnFirstLogin: false,
      };

      const res = await repository.createExternalTenant('BothAge Tenant', validPolicy);
      expect(res.tenantId).toBeDefined();
      expect(res.tenantName).toBe('Acme');
    });
  });

  describe('deleteExternalTenant', () => {
    const tenantId = new UUID();

    it('should successfully delete tenant', async () => {
      mockFetch.mockResolvedValue({ ok: true } as unknown as Response);

      await expect(repository.deleteExternalTenant(tenantId)).resolves.toBeUndefined();

      expect(mockFetch).toHaveBeenCalledWith(
        `https://test-auth.example.com/api/tenant/${tenantId.attributes.value}`,
        expect.objectContaining({
          method: 'DELETE',
          headers: {
            Authorization: 'test-super-key',
            'Content-Type': 'application/json',
          },
        }),
      );
    });

    it('should throw UnauthorizedError when fetch returns non-ok status', async () => {
      mockFetch.mockResolvedValue({ ok: false, status: 400 } as unknown as Response);

      await expect(repository.deleteExternalTenant(tenantId)).rejects.toThrow(UnauthorizedError);
      await expect(repository.deleteExternalTenant(tenantId)).rejects.toThrow('Failed to delete external auth tenant');

      expect(mockFetch).toHaveBeenCalledWith(
        `https://test-auth.example.com/api/tenant/${tenantId.attributes.value}`,
        expect.any(Object),
      );
    });

    it('should throw UnauthorizedError when fetch throws network error', async () => {
      mockFetch.mockRejectedValue(new Error('Network connection failed'));

      await expect(repository.deleteExternalTenant(tenantId)).rejects.toThrow(UnauthorizedError);
      await expect(repository.deleteExternalTenant(tenantId)).rejects.toThrow('Failed to delete external auth tenant');

      expect(mockFetch).toHaveBeenCalledWith(
        `https://test-auth.example.com/api/tenant/${tenantId.attributes.value}`,
        expect.any(Object),
      );
    });

    it('should use correct URL with tenantId value', async () => {
      const specificTenantId = new UUID();
      mockFetch.mockResolvedValue({ ok: true } as unknown as Response);

      await repository.deleteExternalTenant(specificTenantId);

      expect(mockFetch).toHaveBeenCalledWith(
        `https://test-auth.example.com/api/tenant/${specificTenantId.attributes.value}`,
        expect.any(Object),
      );
    });

    it('should include correct headers and use DELETE method', async () => {
      mockFetch.mockResolvedValue({ ok: true } as unknown as Response);

      await repository.deleteExternalTenant(tenantId);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          method: 'DELETE',
          headers: {
            Authorization: mockConfig.superKey,
            'Content-Type': 'application/json',
          },
        }),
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

      await expect(repository.updateAuthExternalUserEmail(authId, newEmail)).resolves.toBeUndefined();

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

    it('should throw UnauthorizedError when fetch returns non-ok status', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 400,
      } as unknown as Response);

      await expect(repository.updateAuthExternalUserEmail(authId, newEmail)).rejects.toThrow(UnauthorizedError);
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

      await expect(repository.updateAuthExternalUserEmail(authId, newEmail)).rejects.toThrow(UnauthorizedError);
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

    it('should throw UnauthorizedError when fetch returns non-ok status', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 400,
      } as unknown as Response);

      await expect(repository.deleteAuthExternalUser(authId)).rejects.toThrow(UnauthorizedError);
      await expect(repository.deleteAuthExternalUser(authId)).rejects.toThrow('Failed to delete external auth user');

      expect(mockFetch).toHaveBeenCalledWith(
        `https://test-auth.example.com/api/user/${authId.attributes.value}?hardDelete=true`,
        expect.any(Object),
      );
    });

    it('should throw UnauthorizedError when fetch throws network error', async () => {
      mockFetch.mockRejectedValue(new Error('Network connection failed'));

      await expect(repository.deleteAuthExternalUser(authId)).rejects.toThrow(UnauthorizedError);
      await expect(repository.deleteAuthExternalUser(authId)).rejects.toThrow('Failed to delete external auth user');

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
        await expect(repository.deleteAuthExternalUser(authId)).rejects.toThrow('Failed to delete external auth user');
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

      expect(mockFetch).toHaveBeenCalledWith(expect.stringContaining('hardDelete=true'), expect.any(Object));
    });
  });

  describe('changeUserPassword', () => {
    it('succeeds when API responds ok', async () => {
      mockFetch.mockResolvedValue({ ok: true, json: vi.fn().mockResolvedValue({}) } as any);
      await expect(
        repository.changeUserPassword({
          authId: { attributes: { value: 'uuid-1' } } as any,
          loginId: 'user@example.com',
          currentPassword: 'Old123!',
          newPassword: 'New123!',
        }),
      ).resolves.toBeUndefined();
      expect(mockFetch).toHaveBeenCalledWith(
        'https://test-auth.example.com/api/user/change-password',
        expect.objectContaining({ method: 'POST' }),
      );
    });

    it('includes applicationId in the request body', async () => {
      mockFetch.mockResolvedValue({ ok: true, json: vi.fn().mockResolvedValue({}) } as any);
      await repository.changeUserPassword({
        authId: { attributes: { value: 'uuid-1' } } as any,
        loginId: 'user@example.com',
        currentPassword: 'Old123!',
        newPassword: 'New123!',
      });
      const [, options] = mockFetch.mock.calls[0] as any;
      const parsed = JSON.parse(options.body);
      expect(parsed.applicationId).toBe('test-client-id');
    });

    it('throws when API returns error with body', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 400,
        text: vi.fn().mockResolvedValue(JSON.stringify({ error: 'bad' })),
      } as unknown as Response);
      await expect(
        repository.changeUserPassword({
          authId: { attributes: { value: 'uuid-1' } } as any,
          loginId: 'user@example.com',
          currentPassword: 'Old',
          newPassword: 'New',
        }),
      ).rejects.toThrow(BadValueError);
    });

    it('throws when API returns error without body', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 500,
        text: vi.fn().mockResolvedValue(''),
      } as any);
      await expect(
        repository.changeUserPassword({
          authId: { attributes: { value: 'uuid-1' } } as any,
          loginId: 'user@example.com',
          currentPassword: 'Old',
          newPassword: 'New',
        }),
      ).rejects.toThrowError(/Failed to change password in FusionAuth \(500\)/);
    });

    it('throws error on 409', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 409,
        text: vi.fn().mockResolvedValue('Incorrect current password'),
      } as any);
      await expect(
        repository.changeUserPassword({
          authId: { attributes: { value: 'uuid-1' } } as any,
          loginId: 'user@example.com',
          currentPassword: 'Old',
          newPassword: 'New',
        }),
      ).rejects.toThrow(UnprocessableEntityError);
      await expect(
        repository.changeUserPassword({
          authId: { attributes: { value: 'uuid-1' } } as any,
          loginId: 'user@example.com',
          currentPassword: 'Old',
          newPassword: 'New',
        }),
      ).rejects.toThrow('Incorrect current password');
    });

    it('throws error on 401', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 401,
        text: vi.fn().mockResolvedValue(''),
      } as any);
      await expect(
        repository.changeUserPassword({
          authId: { attributes: { value: 'uuid-1' } } as any,
          loginId: 'user@example.com',
          currentPassword: 'Old',
          newPassword: 'New',
        }),
      ).rejects.toThrowError(/Failed to change password in FusionAuth \(401\)/);
    });

    it('throws error on 403', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 403,
        text: vi.fn().mockResolvedValue(''),
      } as any);
      await expect(
        repository.changeUserPassword({
          authId: { attributes: { value: 'uuid-1' } } as any,
          loginId: 'user@example.com',
          currentPassword: 'Old',
          newPassword: 'New',
        }),
      ).rejects.toThrowError(/Failed to change password in FusionAuth \(403\)/);
    });

    it('throws error on 404', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 404,
        text: vi.fn().mockResolvedValue(''),
      } as any);
      await expect(
        repository.changeUserPassword({
          authId: { attributes: { value: 'uuid-1' } } as any,
          loginId: 'user@example.com',
          currentPassword: 'Old',
          newPassword: 'New',
        }),
      ).rejects.toThrowError(/Failed to change password in FusionAuth \(404\)/);
    });

    it('throws error on 422', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 422,
        text: vi.fn().mockResolvedValue(''),
      } as any);
      await expect(
        repository.changeUserPassword({
          authId: { attributes: { value: 'uuid-1' } } as any,
          loginId: 'user@example.com',
          currentPassword: 'Old',
          newPassword: 'New',
        }),
      ).rejects.toThrowError(/Failed to change password in FusionAuth \(422\)/);
    });

    it('throws on network error', async () => {
      mockFetch.mockRejectedValue(new Error('net down'));
      await expect(
        repository.changeUserPassword({
          authId: { attributes: { value: 'uuid-1' } } as any,
          loginId: 'user@example.com',
          currentPassword: 'Old',
          newPassword: 'New',
        }),
      ).rejects.toThrow('net down');
    });

    it('throws on timeout (AbortError)', async () => {
      const abortErr = new Error('aborted');
      (abortErr as any).name = 'AbortError';
      mockFetch.mockRejectedValue(abortErr);
      await expect(
        repository.changeUserPassword({
          authId: { attributes: { value: 'uuid-1' } } as any,
          loginId: 'user@example.com',
          currentPassword: 'Old',
          newPassword: 'New',
        }),
      ).rejects.toThrow('Password change failed: request timeout');
    });

    it('sends password change email when template configured', async () => {
      // First call: password change success
      mockFetch.mockResolvedValueOnce({ ok: true, json: vi.fn().mockResolvedValue({}) } as any);
      // Second call: email send success
      mockFetch.mockResolvedValueOnce({ ok: true } as any);

      await expect(
        repository.changeUserPassword({
          authId: { attributes: { value: 'uuid-1' } } as any,
          loginId: 'user@example.com',
          currentPassword: 'Old123!',
          newPassword: 'New123!',
        }),
      ).resolves.toBeUndefined();

      expect(mockFetch).toHaveBeenNthCalledWith(
        1,
        'https://test-auth.example.com/api/user/change-password',
        expect.any(Object),
      );
      expect(mockFetch).toHaveBeenNthCalledWith(
        2,
        'https://test-auth.example.com/api/email/send/pwd-change-tpl-123',
        expect.objectContaining({ method: 'POST' }),
      );
    });

    it('does not throw if password change email fails', async () => {
      // First call: password change success
      mockFetch.mockResolvedValueOnce({ ok: true, json: vi.fn().mockResolvedValue({}) } as any);
      // Second call: email send failure
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: vi.fn().mockResolvedValue('err'),
      } as any);

      await expect(
        repository.changeUserPassword({
          authId: { attributes: { value: 'uuid-1' } } as any,
          loginId: 'user@example.com',
          currentPassword: 'Old123!',
          newPassword: 'New123!',
        }),
      ).resolves.toBeUndefined();

      expect(mockFetch).toHaveBeenNthCalledWith(
        1,
        'https://test-auth.example.com/api/user/change-password',
        expect.any(Object),
      );
      expect(mockFetch).toHaveBeenNthCalledWith(
        2,
        'https://test-auth.example.com/api/email/send/pwd-change-tpl-123',
        expect.any(Object),
      );
    });

    it('sends correct body fields to change-password endpoint', async () => {
      mockFetch.mockResolvedValueOnce({ ok: true, json: vi.fn().mockResolvedValue({}) } as any);
      mockFetch.mockResolvedValueOnce({ ok: true } as any); // email call

      await repository.changeUserPassword({
        authId: { attributes: { value: 'auth-xyz' } } as any,
        loginId: 'person@example.com',
        currentPassword: 'OldPass123!',
        newPassword: 'NewPass123!',
      });

      const [, reqInit] = mockFetch.mock.calls[0] as any; // first call
      const body = JSON.parse(reqInit.body);
      expect(body).toMatchObject({
        loginId: 'person@example.com',
        currentPassword: 'OldPass123!',
        password: 'NewPass123!',
        applicationId: 'test-client-id',
      });
    });

    it('includes authId in email send userIds array', async () => {
      mockFetch.mockResolvedValueOnce({ ok: true, json: vi.fn().mockResolvedValue({}) } as any);
      mockFetch.mockResolvedValueOnce({ ok: true } as any); // email

      await repository.changeUserPassword({
        authId: { attributes: { value: 'auth-12345' } } as any,
        loginId: 'another@example.com',
        currentPassword: 'Old!2345',
        newPassword: 'New!2345',
      });

      const [, emailReqInit] = mockFetch.mock.calls[1] as any; // second call (email)
      const emailBody = JSON.parse(emailReqInit.body);
      expect(emailBody.userIds).toEqual(['auth-12345']);
    });
  });

  describe('error scenarios', () => {
    it('exchangeCodeForTokens should throw UnauthorizedError', async () => {
      mockFetch.mockRejectedValue(new Error('fail'));
      await expect(repository.exchangeCodeForTokens('x')).rejects.toThrow(UnauthorizedError);
      await expect(repository.exchangeCodeForTokens('x')).rejects.toThrow('Failed to exchange code for tokens');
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
      await expect(repository.createAuthExternalUser(p)).rejects.toThrow('Failed to create external auth user');
    });

    it('deleteAuthExternalUser should throw UnauthorizedError on network error', async () => {
      mockFetch.mockRejectedValue(new Error('Network error'));
      const authId = new UUID();
      await expect(repository.deleteAuthExternalUser(authId)).rejects.toThrow(UnauthorizedError);
      await expect(repository.deleteAuthExternalUser(authId)).rejects.toThrow('Failed to delete external auth user');
    });
  });
  describe('createAuthExternalStaff', () => {
    const payload: Oauth2CreatePayload = {
      email: 'staff@example.com',
      password: 'pw',
      firstName: 'Staff',
      lastName: 'User',
      tenantId: new UUID(),
    };

    it('should use existing user if found and send magic email', async () => {
      mockFetch
        // search existing user
        .mockResolvedValueOnce({
          ok: true,
          json: vi.fn().mockResolvedValue({ user: { id: new UUID().attributes.value } }),
        } as unknown as Response)
        // email send
        .mockResolvedValueOnce({
          ok: true,
          text: vi.fn().mockResolvedValue(''),
        } as unknown as Response);

      const res = await repository.createAuthExternalStaff(payload);
      expect(res.email).toBe(payload.email);
      expect(res.authId).toBeDefined();
      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(mockFetch).toHaveBeenCalledWith(
        `https://test-auth.example.com/api/email/send/${mockConfig.magicLoginTemplateId}`,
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
          json: vi.fn().mockResolvedValue({ user: { id: new UUID().attributes.value } }),
          text: vi.fn(),
        } as unknown as Response)
        // email send
        .mockResolvedValueOnce({
          ok: true,
          text: vi.fn().mockResolvedValue(''),
        } as unknown as Response);

      const res = await repository.createAuthExternalStaff(payload);
      expect(res.email).toBe(payload.email);
      expect(res.authId).toBeDefined();
      expect(mockFetch).toHaveBeenNthCalledWith(
        2,
        'https://test-auth.example.com/api/user',
        expect.objectContaining({ method: 'POST' }),
      );
      expect(mockFetch).toHaveBeenNthCalledWith(
        3,
        `https://test-auth.example.com/api/email/send/${mockConfig.magicLoginTemplateId}`,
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

      await expect(repository.createAuthExternalStaff(payload)).rejects.toMatchObject({
        name: 'UnauthorizedError',
        message: 'Failed to create or send magic link to user',
      });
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

      await expect(repository.createAuthExternalStaff(payload)).rejects.toMatchObject({
        name: 'UnauthorizedError',
        message: 'Failed to create or send magic link to user',
      });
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

      await expect(repository.createAuthExternalStaff(payload)).rejects.toMatchObject({
        name: 'UnauthorizedError',
        message: 'Failed to create or send magic link to user',
      });
    });

    it('should throw when API key invalid', async () => {
      mockGetConfig.mockReturnValue({ ...mockConfig, apiKey: '  ' });
      const repo = new ExternalAuthRepository();
      await expect(repo.createAuthExternalStaff(payload)).rejects.toMatchObject({
        name: 'UnauthorizedError',
        message: 'API key is not configured or is invalid',
      });
    });
  });
  describe('sendForgotPasswordUrl', () => {
    const payload: ForgetPasswordPayload = { email: 'staff@example.com' };

    it('posts forgot password request directly and resolves void', async () => {
      mockFetch.mockResolvedValueOnce({ ok: true } as unknown as Response);

      await expect(repository.sendForgotPasswordUrl(payload)).resolves.toBeUndefined();

      expect(mockFetch).toHaveBeenCalledWith(
        'https://test-auth.example.com/api/user/forgot-password',
        expect.objectContaining({
          method: 'POST',
          headers: {
            Authorization: 'test-api-key',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ loginId: 'staff@example.com' }),
        }),
      );
    });

    it('throws Error when forgot-password endpoint fails', async () => {
      // forgot-password -> fails
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        text: vi.fn().mockResolvedValue('bad'),
      } as unknown as Response);

      await expect(repository.sendForgotPasswordUrl(payload)).rejects.toThrow(Error);
      await expect(repository.sendForgotPasswordUrl(payload)).rejects.toThrow('Failed to send forgot password email');
    });
  });

  describe('sendMagicLoginEmail', () => {
    const authId = 'auth-123';
    const firstName = 'John';
    const lastName = 'Doe';

    it('should successfully send magic login email', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        text: vi.fn().mockResolvedValue(''),
      } as unknown as Response);

      await expect(repository.sendMagicLoginEmail(authId, firstName, lastName)).resolves.toBeUndefined();

      expect(mockFetch).toHaveBeenCalledWith(
        'https://test-auth.example.com/api/email/send/tmpl-123',
        expect.objectContaining({
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'test-api-key',
          },
          body: JSON.stringify({
            userIds: [authId],
            requestData: {
              firstName,
              lastName,
            },
          }),
        }),
      );
    });

    it('should throw Error when email send fails', async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 500,
        text: vi.fn().mockResolvedValue('Server error'),
      } as unknown as Response);

      await expect(repository.sendMagicLoginEmail(authId, firstName, lastName)).rejects.toThrow(
        'Failed to send magic login email',
      );
    });

    it('should throw Error when network error occurs', async () => {
      mockFetch.mockRejectedValue(new Error('Network error'));

      await expect(repository.sendMagicLoginEmail(authId, firstName, lastName)).rejects.toThrow(
        'Failed to send magic login email',
      );
    });

    it('should include requestData with firstName and lastName', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        text: vi.fn().mockResolvedValue(''),
      } as unknown as Response);

      await repository.sendMagicLoginEmail(authId, firstName, lastName);

      const [, options] = mockFetch.mock.calls[0] as any;
      const body = JSON.parse(options.body);
      expect(body.requestData).toEqual({
        firstName,
        lastName,
      });
    });

    it('should use correct template ID from config', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        text: vi.fn().mockResolvedValue(''),
      } as unknown as Response);

      await repository.sendMagicLoginEmail(authId, firstName, lastName);

      expect(mockFetch).toHaveBeenCalledWith(expect.stringContaining('/tmpl-123'), expect.any(Object));
    });

    it('should use authId in userIds array', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        text: vi.fn().mockResolvedValue(''),
      } as unknown as Response);

      const testAuthId = 'test-auth-id-456';
      await repository.sendMagicLoginEmail(testAuthId, firstName, lastName);

      const [, options] = mockFetch.mock.calls[0] as any;
      const body = JSON.parse(options.body);
      expect(body.userIds).toEqual([testAuthId]);
    });
  });

  describe('updateExternalTenantPasswordPolicy', () => {
    const tenantId = new UUID();

    it('should successfully update tenant password policy with valid maxLength', async () => {
      const policy = {
        minLength: 8,
        maxLength: 128,
        requireUppercase: true,
        requireLowercase: true,
        requireNumber: true,
        requireSpecialChar: false,
        enforceHistory: true,
        historyCount: 5,
        enableMaxAge: true,
        maxAgeDays: 90,
        enableMinAge: false,
        minAgeDays: null,
        requireChangeOnFirstLogin: true,
      };

      mockFetch.mockResolvedValue({
        ok: true,
      } as unknown as Response);

      await expect(repository.updateExternalTenantPasswordPolicy(tenantId, policy)).resolves.toBeUndefined();

      expect(mockFetch).toHaveBeenCalledWith(
        `https://test-auth.example.com/api/tenant/${tenantId.attributes.value}`,
        expect.objectContaining({
          method: 'PATCH',
          headers: {
            Authorization: 'test-super-key',
            'Content-Type': 'application/json',
          },
        }),
      );

      const [, options] = mockFetch.mock.calls[0] as any;
      const body = JSON.parse(options.body);
      expect(body.tenant.passwordValidationRules.minLength).toBe(8);
      expect(body.tenant.passwordValidationRules.maxLength).toBe(128);
    });

    it('should use safe default for maxLength when not provided', async () => {
      const policy = {
        minLength: 12,
        maxLength: 0, // falsy value
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        enforceHistory: false,
        historyCount: null,
        enableMaxAge: false,
        maxAgeDays: null,
        enableMinAge: false,
        minAgeDays: null,
        requireChangeOnFirstLogin: false,
      };

      mockFetch.mockResolvedValue({
        ok: true,
      } as unknown as Response);

      await repository.updateExternalTenantPasswordPolicy(tenantId, policy);

      const [, options] = mockFetch.mock.calls[0] as any;
      const body = JSON.parse(options.body);
      // Should use Math.max(minLength + 1, 256) = 256
      expect(body.tenant.passwordValidationRules.maxLength).toBe(256);
      expect(body.tenant.passwordValidationRules.maxLength).toBeGreaterThan(
        body.tenant.passwordValidationRules.minLength,
      );
    });

    it('should throw BadValueError when maxLength equals minLength', async () => {
      const policy = {
        minLength: 10,
        maxLength: 10, // equal to minLength
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        enforceHistory: false,
        historyCount: null,
        enableMaxAge: false,
        maxAgeDays: null,
        enableMinAge: false,
        minAgeDays: null,
        requireChangeOnFirstLogin: false,
      };

      await expect(repository.updateExternalTenantPasswordPolicy(tenantId, policy)).rejects.toThrow(
        expect.objectContaining({
          name: 'BadValueError',
          message: 'Password maximum length must be greater than minimum length',
        }),
      );

      // Should not call FusionAuth API
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should throw BadValueError when maxLength is less than minLength', async () => {
      const policy = {
        minLength: 15,
        maxLength: 10, // less than minLength
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        enforceHistory: false,
        historyCount: null,
        enableMaxAge: false,
        maxAgeDays: null,
        enableMinAge: false,
        minAgeDays: null,
        requireChangeOnFirstLogin: false,
      };

      await expect(repository.updateExternalTenantPasswordPolicy(tenantId, policy)).rejects.toThrow(
        expect.objectContaining({
          name: 'BadValueError',
          message: 'Password maximum length must be greater than minimum length',
        }),
      );

      // Should not call FusionAuth API
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should handle large minLength with appropriate maxLength default', async () => {
      const policy = {
        minLength: 250,
        maxLength: 0, // falsy, should default
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        enforceHistory: false,
        historyCount: null,
        enableMaxAge: false,
        maxAgeDays: null,
        enableMinAge: false,
        minAgeDays: null,
        requireChangeOnFirstLogin: false,
      };

      mockFetch.mockResolvedValue({
        ok: true,
      } as unknown as Response);

      await repository.updateExternalTenantPasswordPolicy(tenantId, policy);

      const [, options] = mockFetch.mock.calls[0] as any;
      const body = JSON.parse(options.body);
      // Should use Math.max(250 + 1, 256) = 256 (since 256 > 251)
      expect(body.tenant.passwordValidationRules.maxLength).toBe(256);
      expect(body.tenant.passwordValidationRules.maxLength).toBeGreaterThan(250);
    });

    it('should handle very large minLength (> 256) with maxLength = minLength + 1', async () => {
      const policy = {
        minLength: 300,
        maxLength: 0, // falsy, should default
        requireUppercase: false,
        requireLowercase: false,
        requireNumber: false,
        requireSpecialChar: false,
        enforceHistory: false,
        historyCount: null,
        enableMaxAge: false,
        maxAgeDays: null,
        enableMinAge: false,
        minAgeDays: null,
        requireChangeOnFirstLogin: false,
      };

      mockFetch.mockResolvedValue({
        ok: true,
      } as unknown as Response);

      await repository.updateExternalTenantPasswordPolicy(tenantId, policy);

      const [, options] = mockFetch.mock.calls[0] as any;
      const body = JSON.parse(options.body);
      // Should use Math.max(300 + 1, 256) = 301
      expect(body.tenant.passwordValidationRules.maxLength).toBe(301);
      expect(body.tenant.passwordValidationRules.maxLength).toBeGreaterThan(300);
    });
  });
});
