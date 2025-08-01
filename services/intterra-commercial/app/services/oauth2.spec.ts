import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, afterEach, expect, vi } from 'vitest';
import { ExternalAuthUserService } from './oauth2';
import { User, type UserAttributes } from '@domain/entities/user';
import type {
  IOauth2Repository,
  IUserRepository,
  CodePayload,
  AuthUrlResponse,
  ExchangeCodeResponse,
  AuthUserData,
  Oauth2CreatePayload,
  Oauth2CreateResponseData
} from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import { ConfigurationError, ForbiddenError, NotFoundError } from '@intterra/errors';
import jwt from 'jsonwebtoken';

// Mock jwt module
vi.mock('jsonwebtoken', () => ({
  default: {
    sign: vi.fn(() => 'mocked-token')
  }
}));

const mockJwt = vi.mocked(jwt);

// Test constants
const MOCK_AUTH_USER_ID = '550e8400-e29b-41d4-a716-446655440000';
const MOCK_JWT_SECRET = 'test-jwt-secret';

function createMockUser(overrides: Partial<UserAttributes> = {}): User {
  const attributes = {
    authId: new UUID(),
    tenantId: new UUID(),
    firstName: 'John',
    middleName: null,
    lastName: 'Doe',
    email: 'john.doe@example.com',
    username: 'johndoe',
    mfaName: null,
    mfaEnabled: false,
    isSystemApplicationUser: false,
    isActive: true,
    ...overrides
  };

  return new User(
    attributes,
    {
      id: new UUID(),
      createdAt: new Date('2024-01-01T00:00:00.000Z'),
      updatedAt: new Date('2024-01-01T00:00:00.000Z'),
      createdBy: new UUID()
    }
  );
}

function mockOauth2Repo(): MockedObject<IOauth2Repository> {
  return {
    getAuthUrl: vi.fn(),
    exchangeCodeForTokens: vi.fn(),
    decodeIdToken: vi.fn(),
    createAuthExternalUser: vi.fn(),
  };
}

function mockUserRepo(): MockedObject<IUserRepository> {
  return {
    add: vi.fn(),
    getById: vi.fn(),
    getByAuthId: vi.fn(),
    getByEmail: vi.fn(),
    getByUsername: vi.fn(),
    update: vi.fn(),
  };
}

describe('ExternalAuthUserService', () => {
  let oauth2Repo: MockedObject<IOauth2Repository>;
  let userRepo: MockedObject<IUserRepository>;
  let service: ExternalAuthUserService;

  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetAllMocks();

    // Set up environment variable
    process.env = {
      ...originalEnv,
      JWT_SECRET: MOCK_JWT_SECRET
    };

    oauth2Repo = mockOauth2Repo();
    userRepo = mockUserRepo();
    service = new ExternalAuthUserService(oauth2Repo, userRepo);
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('constructor', () => {
    it('throws ConfigurationError when JWT_SECRET is not set', () => {
      delete process.env.JWT_SECRET;

      expect(() => {
        new ExternalAuthUserService(oauth2Repo, userRepo);
      }).toThrow(ConfigurationError);
      expect(() => {
        new ExternalAuthUserService(oauth2Repo, userRepo);
      }).toThrow('JWT_SECRET environment variable is not set');
    });

    it('initializes successfully when JWT_SECRET is set', () => {
      process.env.JWT_SECRET = MOCK_JWT_SECRET;

      expect(() => {
        new ExternalAuthUserService(oauth2Repo, userRepo);
      }).not.toThrow();
    });
  });

  describe('externalAuthUrl', () => {
    it('returns auth URL with generated state', async () => {
      const mockAuthResponse: AuthUrlResponse = {
        authUrl: 'https://auth.example.com/oauth/authorize?state=test-state'
      };

      oauth2Repo.getAuthUrl.mockResolvedValue(mockAuthResponse);

      const result = await service.externalAuthUrl();

      expect(result).toEqual({
        authUrl: mockAuthResponse.authUrl
      });
      expect(oauth2Repo.getAuthUrl).toHaveBeenCalledOnce();
      expect(oauth2Repo.getAuthUrl).toHaveBeenCalledWith(expect.any(String));
    });

    it('propagates repository errors', async () => {
      const error = new Error('Repository error');
      oauth2Repo.getAuthUrl.mockRejectedValue(error);

      await expect(service.externalAuthUrl()).rejects.toThrow(error);
    });
  });

  describe('handleCallback', () => {
    const mockCodePayload: CodePayload = {
      code: 'auth-code-123'
    };

    const mockExchangeResponse: ExchangeCodeResponse = {
      accessToken: 'access-token',
      idToken: 'id-token',
      userId: 'user-123',
      scope: 'openid email',
      tokenType: 'Bearer'
    };

    const mockAuthUserData: AuthUserData = {
      sub: MOCK_AUTH_USER_ID,
      email: 'user@example.com',
      emailVerified: true,
      givenName: 'John',
      familyName: 'Doe',
      preferredUsername: 'johndoe',
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
      iss: 'https://auth.example.com',
      aud: 'client-id'
    };

    it('successfully handles callback for active user', async () => {
      const mockUser = createMockUser({
        authId: new UUID(mockAuthUserData.sub),
        email: 'user@example.com',
        isActive: true,
        isSystemApplicationUser: false
      });

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);

      const result = await service.handleCallback(mockCodePayload);

      expect(result).toEqual({
        accessToken: 'mocked-token',
        email: mockUser.attributes.email,
        userId: mockUser.id.attributes.value
      });

      expect(oauth2Repo.exchangeCodeForTokens).toHaveBeenCalledWith(mockCodePayload.code);
      expect(oauth2Repo.decodeIdToken).toHaveBeenCalledWith(mockExchangeResponse.idToken);
      expect(userRepo.getByAuthId).toHaveBeenCalledWith(new UUID(mockAuthUserData.sub));
      expect(mockJwt.sign).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionId: expect.any(String),
          userId: mockUser.id.attributes.value,
          externalAuthUserId: mockAuthUserData.sub,
          email: mockAuthUserData.email,
          isSystemApplicationUser: mockUser.attributes.isSystemApplicationUser,
          iat: expect.any(Number)
        }),
        MOCK_JWT_SECRET,
        { expiresIn: '8h' }
      );
    });

    it('throws NotFoundError when user profile not found', async () => {
      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(null);

      await expect(service.handleCallback(mockCodePayload)).rejects.toThrow(NotFoundError);
      await expect(service.handleCallback(mockCodePayload)).rejects.toThrow('User profile not found');
    });

    it('throws ForbiddenError when user account is deactivated', async () => {
      const mockInactiveUser = createMockUser({
        authId: new UUID(mockAuthUserData.sub),
        isActive: false
      });

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockInactiveUser);

      await expect(service.handleCallback(mockCodePayload)).rejects.toThrow(ForbiddenError);
      await expect(service.handleCallback(mockCodePayload)).rejects.toThrow('Account is deactivated');
    });

    it('handles system application users correctly', async () => {
      const mockSystemUser = createMockUser({
        authId: new UUID(mockAuthUserData.sub),
        email: 'system@example.com',
        isActive: true,
        isSystemApplicationUser: true
      });

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockSystemUser);

      const result = await service.handleCallback(mockCodePayload);

      expect(result).toEqual({
        accessToken: 'mocked-token',
        email: mockSystemUser.attributes.email,
        userId: mockSystemUser.id.attributes.value
      });

      expect(mockJwt.sign).toHaveBeenCalledWith(
        expect.objectContaining({
          isSystemApplicationUser: true
        }),
        MOCK_JWT_SECRET,
        { expiresIn: '8h' }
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
  });

  describe('externalAuthUserCreate', () => {
    const mockCreatePayload: Oauth2CreatePayload = {
      email: 'newuser@example.com',
      password: 'securepassword123',
      firstName: 'Jane',
      lastName: 'Smith'
    };

    const mockCreateResponse: Oauth2CreateResponseData = {
      authId: 'new-auth-id-123',
      email: 'newuser@example.com'
    };

    it('successfully creates external auth user', async () => {
      oauth2Repo.createAuthExternalUser.mockResolvedValue(mockCreateResponse);

      const result = await service.externalAuthUserCreate(mockCreatePayload);

      expect(result).toEqual({
        authId: mockCreateResponse.authId,
        email: mockCreateResponse.email
      });
      expect(oauth2Repo.createAuthExternalUser).toHaveBeenCalledWith(mockCreatePayload);
    });

    it('propagates repository errors', async () => {
      const error = new Error('Create user error');
      oauth2Repo.createAuthExternalUser.mockRejectedValue(error);

      await expect(service.externalAuthUserCreate(mockCreatePayload)).rejects.toThrow(error);
    });
  });

  describe('generateAppToken (private method)', () => {
    it('generates token with correct payload and options', async () => {
      const mockUser = createMockUser({
        isActive: true,
        isSystemApplicationUser: false
      });

      const mockAuthUserData: AuthUserData = {
        sub: MOCK_AUTH_USER_ID,
        email: 'user@example.com',
        emailVerified: true,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
        iss: 'https://auth.example.com',
        aud: 'client-id'
      };

      const mockExchangeResponse: ExchangeCodeResponse = {
        accessToken: 'access-token',
        idToken: 'id-token',
        userId: 'user-123',
        scope: 'openid email',
        tokenType: 'Bearer'
      };

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);

      await service.handleCallback({ code: 'test-code' });

      // Verify that the JWT was signed with the correct parameters
      expect(mockJwt.sign).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionId: expect.any(String),
          userId: mockUser.id.attributes.value,
          externalAuthUserId: mockAuthUserData.sub,
          email: mockAuthUserData.email,
          isSystemApplicationUser: mockUser.attributes.isSystemApplicationUser,
          iat: expect.any(Number)
        }),
        MOCK_JWT_SECRET,
        { expiresIn: '8h' }
      );
    });
  });
});
