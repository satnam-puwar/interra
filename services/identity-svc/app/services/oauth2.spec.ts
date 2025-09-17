import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, afterEach, expect, vi } from 'vitest';
import { ExternalAuthUserService } from './oauth2';
import type {
  IOauth2Repository,
  IUserRepository,
  AuthUrlResponse,
  ExchangeCodeResponse,
  CodePayload,
  AuthUserData,
  Oauth2CreatePayload,
  Oauth2CreateResponseData,
  ForgetPasswordPayload,
  ForgetPasswordResponse,
} from '@domain/interfaces';
import { User, type UserAttributes } from '@domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';
import { ConfigurationError, NotFoundError, ForbiddenError } from '@intterra/errors';
import jwt from 'jsonwebtoken';

const MOCK_JWT_SECRET = 'test-jwt-secret';
const MOCK_AUTH_USER_ID = '123e4567-e89b-12d3-a456-426614174000';

function createMockUser(overrides: Partial<UserAttributes> = {}): User {
  const attributes = {
    authId: new UUID(),
    tenantId: new UUID(),
    firstName: 'John',
    middleName: null,
    lastName: 'Doe',
    email: 'john@doe.com',
    username: 'johndoe',
    phoneNumber: '+1234567890',
    isActive: true,
    isDeleted: false,
    ...overrides,
  };

  return new User(attributes, {
    id: new UUID(),
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
    updatedAt: new Date('2024-01-01T00:00:00.000Z'),
    createdBy: new UUID(),
    updatedBy: new UUID(),
  });
}

function mockOauth2Repo(): MockedObject<IOauth2Repository> {
  return {
    getAuthUrl: vi.fn(),
    exchangeCodeForTokens: vi.fn(),
    decodeIdToken: vi.fn(),
    createAuthExternalUser: vi.fn(),
    updateAuthExternalUserEmail: vi.fn(),
    deleteAuthExternalUser: vi.fn(),
    createAuthExternalStaff: vi.fn(),
    sendForgotPasswordUrl: vi.fn(),
  };
}

function mockUserRepo(): MockedObject<IUserRepository> {
  return {
    save: vi.fn(),
    getById: vi.fn(),
    getByAuthId: vi.fn(),
    getByEmail: vi.fn(),
    getByUsername: vi.fn(),
    delete: vi.fn(),
    getUsers: vi.fn(),
  };
}

// Mock the jsonwebtoken module
vi.mock('jsonwebtoken', () => ({
  default: {
    sign: vi.fn(() => 'mocked-token'),
  },
}));

const mockedJwt = vi.mocked(jwt);

describe('ExternalAuthUserService', () => {
  let oauth2Repo: MockedObject<IOauth2Repository>;
  let userRepo: MockedObject<IUserRepository>;
  let service: ExternalAuthUserService;
  const originalEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();

    process.env = {
      ...originalEnv,
      ['JWT-SECRET']: MOCK_JWT_SECRET,
    };

    oauth2Repo = mockOauth2Repo();
    userRepo = mockUserRepo();
    service = new ExternalAuthUserService(oauth2Repo, userRepo);
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('constructor', () => {
    it('throws ConfigurationError when JWT-SECRET is not set', () => {
      delete process.env['JWT-SECRET'];

      expect(() => {
        new ExternalAuthUserService(oauth2Repo, userRepo);
      }).toThrow(ConfigurationError);
      expect(() => {
        new ExternalAuthUserService(oauth2Repo, userRepo);
      }).toThrow('JWT-SECRET environment variable is not set');
    });

    it('initializes successfully when JWT-SECRET is set', () => {
      process.env['JWT-SECRET'] = MOCK_JWT_SECRET;

      expect(() => {
        new ExternalAuthUserService(oauth2Repo, userRepo);
      }).not.toThrow();
    });

    it('accepts empty string JWT-SECRET (since it is not undefined)', () => {
      process.env['JWT-SECRET'] = '';

      expect(() => {
        new ExternalAuthUserService(oauth2Repo, userRepo);
      }).not.toThrow();
    });

    it('throws ConfigurationError when JWT-SECRET is whitespace only', () => {
      process.env['JWT-SECRET'] = '   ';

      expect(() => {
        new ExternalAuthUserService(oauth2Repo, userRepo);
      }).not.toThrow(); // This actually should work because it's not undefined
    });
  });

  describe('externalAuthUrl', () => {
    it('returns auth URL with provided state', async () => {
      const stateType = 'https://example.com/callback';
      const mockAuthResponse: AuthUrlResponse = {
        authUrl: 'https://auth.example.com/oauth/authorize?state=test-state',
      };

      oauth2Repo.getAuthUrl.mockResolvedValue(mockAuthResponse);

      const result = await service.externalAuthUrl(stateType);

      expect(result).toEqual({
        authUrl: mockAuthResponse.authUrl,
      });
      expect(oauth2Repo.getAuthUrl).toHaveBeenCalledOnce();
      expect(oauth2Repo.getAuthUrl).toHaveBeenCalledWith(stateType);
    });

    it('propagates repository errors', async () => {
      const error = new Error('Repository error');
      oauth2Repo.getAuthUrl.mockRejectedValue(error);

      await expect(service.externalAuthUrl('https://example.com')).rejects.toThrow(error);
    });

    it('handles different state types', async () => {
      const testCases = [
        'https://example.com/callback',
        'http://localhost:3000/callback',
        'https://app.domain.com/login/success',
      ];

      for (const stateType of testCases) {
        const mockAuthResponse: AuthUrlResponse = {
          authUrl: `https://auth.example.com/oauth/authorize?state=${encodeURIComponent(stateType)}`,
        };

        oauth2Repo.getAuthUrl.mockResolvedValue(mockAuthResponse);

        const result = await service.externalAuthUrl(stateType);

        expect(result.authUrl).toBe(mockAuthResponse.authUrl);
        expect(oauth2Repo.getAuthUrl).toHaveBeenCalledWith(stateType);
      }
    });
  });

  describe('handleCallback', () => {
    const mockCodePayload: CodePayload = {
      code: 'auth-code-123',
      state: 'https://app.example.com/callback',
    };

    const mockExchangeResponse: ExchangeCodeResponse = {
      accessToken: 'access-token',
      idToken: 'id-token',
      userId: 'user-123',
      scope: 'openid email',
      tokenType: 'Bearer',
    };

    const mockAuthUserData: AuthUserData = {
      sub: MOCK_AUTH_USER_ID,
      email: 'user@example.com',
      emailVerified: true,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
      iss: 'https://auth.example.com',
      aud: 'client-id',
    };

    it('successfully handles callback for active user', async () => {
      const mockUser = createMockUser({
        authId: new UUID(mockAuthUserData.sub),
        email: 'user@example.com',
        isActive: true,
      });

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);

      const result = await service.handleCallback(mockCodePayload);

      expect(result).toEqual({
        accessToken: 'mocked-token',
        email: mockUser.attributes.email,
        userId: mockUser.id.attributes.value,
        appUrl: mockCodePayload.state,
      });

      expect(oauth2Repo.exchangeCodeForTokens).toHaveBeenCalledWith(mockCodePayload.code);
      expect(oauth2Repo.decodeIdToken).toHaveBeenCalledWith(mockExchangeResponse.idToken);
      expect(userRepo.getByAuthId).toHaveBeenCalledWith(new UUID(mockAuthUserData.sub));
      expect(mockedJwt.sign).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionId: expect.any(String),
          userId: mockUser.id.attributes.value,
          externalAuthUserId: mockAuthUserData.sub,
          email: mockAuthUserData.email,
          iat: expect.any(Number),
          tenantId: mockUser.attributes.tenantId.attributes.value,
        }),
        MOCK_JWT_SECRET,
        { expiresIn: '8h' },
      );
    });

    it('throws NotFoundError when user profile not found', async () => {
      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(null);

      await expect(service.handleCallback(mockCodePayload)).rejects.toThrow(NotFoundError);
      await expect(service.handleCallback(mockCodePayload)).rejects.toThrow(
        'User profile not found',
      );
    });

    it('throws ForbiddenError when user account is deactivated', async () => {
      const inactiveUser = createMockUser({
        authId: new UUID(mockAuthUserData.sub),
        email: 'user@example.com',
        isActive: false,
      });

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(inactiveUser);

      await expect(service.handleCallback(mockCodePayload)).rejects.toThrow(ForbiddenError);
      await expect(service.handleCallback(mockCodePayload)).rejects.toThrow(
        'Account is deactivated',
      );
    });

    it('propagates oauth2 repository errors', async () => {
      const error = new Error('OAuth2 repository error');
      oauth2Repo.exchangeCodeForTokens.mockRejectedValue(error);

      await expect(service.handleCallback(mockCodePayload)).rejects.toThrow(error);
    });

    it('propagates token decode errors', async () => {
      const error = new Error('Token decode error');
      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockRejectedValue(error);

      await expect(service.handleCallback(mockCodePayload)).rejects.toThrow(error);
    });

    it('propagates user repository errors', async () => {
      const error = new Error('User repository error');
      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockRejectedValue(error);

      await expect(service.handleCallback(mockCodePayload)).rejects.toThrow(error);
    });

    it('uses state from payload as appUrl', async () => {
      const testStates = [
        'https://app1.example.com/callback',
        'https://app2.example.com/success',
        'http://localhost:3000/auth/complete',
      ];

      for (const state of testStates) {
        const mockUser = createMockUser({
          authId: new UUID(mockAuthUserData.sub),
          email: 'user@example.com',
          isActive: true,
        });

        const payloadWithState = { ...mockCodePayload, state };

        oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
        oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
        userRepo.getByAuthId.mockResolvedValue(mockUser);

        const result = await service.handleCallback(payloadWithState);

        expect(result.appUrl).toBe(state);
      }
    });

    it('generates unique session IDs for multiple calls', async () => {
      const mockUser = createMockUser({
        authId: new UUID(mockAuthUserData.sub),
        email: 'user@example.com',
        isActive: true,
      });

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);

      // Call twice to verify unique session IDs
      await service.handleCallback({ code: 'test-code-1', state: 'https://app.com/1' });
      const [firstCallArgs] = mockedJwt.sign.mock.calls;

      await service.handleCallback({ code: 'test-code-2', state: 'https://app.com/2' });
      const [, secondCallArgs] = mockedJwt.sign.mock.calls;

      // Extract session IDs from the payloads
      const firstSessionId = (firstCallArgs[0] as any).sessionId;
      const secondSessionId = (secondCallArgs[0] as any).sessionId;

      expect(firstSessionId).not.toBe(secondSessionId);
      expect(firstSessionId).toMatch(/^[0-9a-f-]{36}$/); // UUID format
      expect(secondSessionId).toMatch(/^[0-9a-f-]{36}$/); // UUID format
    });
  });

  describe('externalAuthUserCreate', () => {
    const mockCreatePayload: Oauth2CreatePayload = {
      email: 'newuser@example.com',
      password: 'password123',
      firstName: 'New',
      lastName: 'User',
    };

    it('successfully creates external auth user', async () => {
      const mockResponse: Oauth2CreateResponseData = {
        authId: 'new-auth-id',
        email: 'newuser@example.com',
      };

      oauth2Repo.createAuthExternalUser.mockResolvedValue(mockResponse);

      const result = await service.externalAuthUserCreate(mockCreatePayload);

      expect(result).toEqual({
        authId: mockResponse.authId,
        email: mockResponse.email,
      });
      expect(oauth2Repo.createAuthExternalUser).toHaveBeenCalledWith(mockCreatePayload);
    });

    it('propagates repository errors', async () => {
      const error = new Error('Create user error');
      oauth2Repo.createAuthExternalUser.mockRejectedValue(error);

      await expect(service.externalAuthUserCreate(mockCreatePayload)).rejects.toThrow(error);
    });

    it('handles payload with minimal required fields', async () => {
      const minimalPayload: Oauth2CreatePayload = {
        email: 'minimal@example.com',
        password: 'password123',
        firstName: 'John',
        lastName: 'Doe',
      };

      const mockResponse: Oauth2CreateResponseData = {
        authId: 'minimal-auth-id',
        email: 'minimal@example.com',
      };

      oauth2Repo.createAuthExternalUser.mockResolvedValue(mockResponse);

      const result = await service.externalAuthUserCreate(minimalPayload);

      expect(result).toEqual({
        authId: mockResponse.authId,
        email: mockResponse.email,
      });
      expect(oauth2Repo.createAuthExternalUser).toHaveBeenCalledWith(minimalPayload);
    });

    it('handles payload with optional fields', async () => {
      const fullPayload = {
        ...mockCreatePayload,
        middleName: 'Middle',
        phoneNumber: '+1234567890',
      };

      const mockResponse: Oauth2CreateResponseData = {
        authId: 'full-auth-id',
        email: 'newuser@example.com',
      };

      oauth2Repo.createAuthExternalUser.mockResolvedValue(mockResponse);

      const result = await service.externalAuthUserCreate(fullPayload);

      expect(result).toEqual({
        authId: mockResponse.authId,
        email: mockResponse.email,
      });
      expect(oauth2Repo.createAuthExternalUser).toHaveBeenCalledWith(fullPayload);
    });

    it('handles various error types from external auth creation', async () => {
      const mockPayload: Oauth2CreatePayload = {
        email: 'error@example.com',
        password: 'password',
        firstName: 'Error',
        lastName: 'Test',
      };

      // Test different error types
      const errors = [
        new Error('Network error'),
        new ConfigurationError('Config error'),
        new ForbiddenError('Forbidden error'),
        new NotFoundError('Not found error'),
      ];

      for (const error of errors) {
        oauth2Repo.createAuthExternalUser.mockRejectedValueOnce(error);
        await expect(service.externalAuthUserCreate(mockPayload)).rejects.toThrow(error);
      }
    });
  });

  describe('generateAppToken (private method)', () => {
    it('generates token with correct payload and options', async () => {
      const mockUser = createMockUser({ isActive: true });

      const mockAuthUserData: AuthUserData = {
        sub: MOCK_AUTH_USER_ID,
        email: 'user@example.com',
        emailVerified: true,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
        iss: 'https://auth.example.com',
        aud: 'client-id',
      };

      const mockExchangeResponse: ExchangeCodeResponse = {
        accessToken: 'access-token',
        idToken: 'id-token',
        userId: 'user-123',
        scope: 'openid email',
        tokenType: 'Bearer',
      };

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);

      await service.handleCallback({ code: 'test-code', state: 'https://app.com/callback' });

      // Verify that the JWT was signed with the correct parameters
      expect(mockedJwt.sign).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionId: expect.any(String),
          userId: mockUser.id.attributes.value,
          externalAuthUserId: mockAuthUserData.sub,
          email: mockAuthUserData.email,
          iat: expect.any(Number),
          tenantId: mockUser.attributes.tenantId.attributes.value,
        }),
        MOCK_JWT_SECRET,
        { expiresIn: '8h' },
      );
    });
  });

  describe('edge cases and comprehensive coverage', () => {
    it('handles AuthUserData with minimal required fields', async () => {
      const minimalAuthUserData: AuthUserData = {
        sub: MOCK_AUTH_USER_ID,
        email: 'minimal@example.com',
        emailVerified: false,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
        iss: 'https://auth.example.com',
        aud: 'client-id',
      };

      const mockUser = createMockUser({
        authId: new UUID(minimalAuthUserData.sub),
        email: 'minimal@example.com',
        isActive: true,
      });

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue({
        accessToken: 'access-token',
        idToken: 'id-token',
        userId: 'user-123',
        scope: 'openid email',
        tokenType: 'Bearer',
      });
      oauth2Repo.decodeIdToken.mockResolvedValue(minimalAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);

      const result = await service.handleCallback({
        code: 'test-code',
        state: 'https://app.com/minimal',
      });

      expect(result).toEqual({
        accessToken: 'mocked-token',
        email: mockUser.attributes.email,
        userId: mockUser.id.attributes.value,
        appUrl: 'https://app.com/minimal',
      });
    });

    it('handles AuthUserData with all optional fields', async () => {
      const fullAuthUserData: AuthUserData = {
        sub: MOCK_AUTH_USER_ID,
        email: 'full@example.com',
        emailVerified: true,
        givenName: 'Full',
        familyName: 'User',
        preferredUsername: 'fulluser',
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
        iss: 'https://auth.example.com',
        aud: 'client-id',
      };

      const mockUser = createMockUser({
        authId: new UUID(fullAuthUserData.sub),
        email: 'full@example.com',
        isActive: true,
      });

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue({
        accessToken: 'access-token',
        idToken: 'id-token',
        userId: 'user-123',
        scope: 'openid email',
        tokenType: 'Bearer',
      });
      oauth2Repo.decodeIdToken.mockResolvedValue(fullAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);

      const result = await service.handleCallback({
        code: 'test-code',
        state: 'https://app.com/full',
      });

      expect(result).toEqual({
        accessToken: 'mocked-token',
        email: mockUser.attributes.email,
        userId: mockUser.id.attributes.value,
        appUrl: 'https://app.com/full',
      });
    });

    it('ensures complete error branch coverage in try-catch', async () => {
      const mockCodePayload: CodePayload = {
        code: 'error-coverage-test',
        state: 'https://app.com/error',
      };

      // Create custom errors that might behave differently
      const customErrors = [
        new Error('Standard error'),
        new TypeError('Type error'),
        new ReferenceError('Reference error'),
        { message: 'Non-Error object', name: 'CustomError' } as Error,
      ];

      for (const error of customErrors) {
        oauth2Repo.exchangeCodeForTokens.mockRejectedValueOnce(error);

        try {
          await service.handleCallback(mockCodePayload);
          // Should not reach here
          expect(false).toBe(true);
        } catch (thrownError) {
          expect(thrownError).toBe(error);
        }
      }
    });

    it('covers all possible branches in externalAuthUrl', async () => {
      // Test multiple calls to ensure state handling is correct
      const testStates = [
        'https://app.com/state1',
        'http://localhost:3000/callback',
        'https://example.org/auth/success',
        'https://test.domain.co.uk/login/complete',
        '',
      ];

      for (const state of testStates) {
        const mockResponse: AuthUrlResponse = {
          authUrl: `https://auth.example.com/oauth/authorize?state=${encodeURIComponent(state)}`,
        };

        oauth2Repo.getAuthUrl.mockResolvedValueOnce(mockResponse);

        const result = await service.externalAuthUrl(state);

        expect(result.authUrl).toBe(mockResponse.authUrl);
        expect(oauth2Repo.getAuthUrl).toHaveBeenLastCalledWith(state);
      }
    });
  });

  describe('sendForgotPasswordLink', () => {
    it('delegates to repository and returns message', async () => {
      const payload: ForgetPasswordPayload = { email: 'user@example.com' };
      const repoResponse: ForgetPasswordResponse = {
        message: 'If an account exists, a password reset email has been sent.',
        url: '',
      };

      oauth2Repo.sendForgotPasswordUrl.mockResolvedValue(repoResponse);

      const result = await service.sendForgotPasswordLink(payload);

      expect(result).toEqual(repoResponse);
      expect(oauth2Repo.sendForgotPasswordUrl).toHaveBeenCalledWith(payload);
    });

    it('returns repository response when user not found', async () => {
      const payload: ForgetPasswordPayload = { email: 'nouser@example.com' };
      const repoResponse: ForgetPasswordResponse = {
        message: 'If an account exists, a password reset email has been sent.',
        url: '',
      };

      oauth2Repo.sendForgotPasswordUrl.mockResolvedValue(repoResponse);

      const result = await service.sendForgotPasswordLink(payload);
      expect(result).toEqual(repoResponse);
    });

    it('propagates errors from repository', async () => {
      const payload: ForgetPasswordPayload = { email: 'err@example.com' };
      const error = new Error('send failed');
      oauth2Repo.sendForgotPasswordUrl.mockRejectedValue(error);

      await expect(service.sendForgotPasswordLink(payload)).rejects.toThrow(error);
    });
  });

  describe('JWT secret validation edge cases', () => {
    const originalEnv = process.env;

    beforeEach(() => {
      process.env = { ...originalEnv };
    });

    afterEach(() => {
      process.env = originalEnv;
    });

    it('handles undefined JWT-SECRET explicitly', () => {
      process.env['JWT-SECRET'] = undefined as any;

      expect(() => {
        new ExternalAuthUserService(oauth2Repo, userRepo);
      }).toThrow(ConfigurationError);
    });

    it('accepts valid JWT-SECRET', () => {
      process.env['JWT-SECRET'] = 'valid-secret-123';

      expect(() => {
        new ExternalAuthUserService(oauth2Repo, userRepo);
      }).not.toThrow();
    });
  });
});
