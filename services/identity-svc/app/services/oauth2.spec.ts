import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, afterEach, expect, vi } from 'vitest';
import { ExternalAuthUserService } from './oauth2';
import { User, type UserAttributes } from '@domain/entities/user';
import { Tenant, type TenantAttributes } from '@domain/entities/tenant';
import type {
  IOauth2Repository,
  IUserRepository,
  ITenantRepository,
  CodePayload,
  AuthUrlResponse,
  ExchangeCodeResponse,
  AuthUserData,
  Oauth2CreatePayload,
  Oauth2CreateResponseData,
} from '@domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import { ConfigurationError, ForbiddenError, NotFoundError } from '@intterra/errors';
import jwt from 'jsonwebtoken';

// Mock jwt module
vi.mock('jsonwebtoken', () => ({
  default: {
    sign: vi.fn(() => 'mocked-token'),
  },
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
    phoneNumber: '+1234567890',
    isActive: true,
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

function createMockTenant(overrides: Partial<TenantAttributes> = {}): Tenant {
  const attributes = {
    authId: new UUID(),
    name: 'Test Tenant',
    address: '123 Test Street',
    contactNumber: '+1234567890',
    email: 'test@tenant.com',
    contactEmail: 'test@tenant.com', // Add this line
    isActive: true,
    ...overrides,
  };

  return new Tenant(attributes, {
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

function mockTenantRepo(): MockedObject<ITenantRepository> {
  return {
    save: vi.fn(),
    getById: vi.fn(),
    getByName: vi.fn(),
    searchTenantsWithModules: vi.fn(),
    enableModuleForTenant: vi.fn(),
    getTenantModules: vi.fn(),
    setTenantModuleStatus: vi.fn(),
    delete: vi.fn(),
  };
}

describe('ExternalAuthUserService', () => {
  let oauth2Repo: MockedObject<IOauth2Repository>;
  let userRepo: MockedObject<IUserRepository>;
  let tenantRepo: MockedObject<ITenantRepository>;
  let service: ExternalAuthUserService;

  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetAllMocks();

    // Set up environment variable
    process.env = {
      ...originalEnv,
      ['JWT-SECRET']: MOCK_JWT_SECRET,
    };

    oauth2Repo = mockOauth2Repo();
    userRepo = mockUserRepo();
    tenantRepo = mockTenantRepo();
    service = new ExternalAuthUserService(oauth2Repo, userRepo, tenantRepo);
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('constructor', () => {
    it('throws ConfigurationError when JWT-SECRET is not set', () => {
      delete process.env['JWT-SECRET'];

      expect(() => {
        new ExternalAuthUserService(oauth2Repo, userRepo, tenantRepo);
      }).toThrow(ConfigurationError);
      expect(() => {
        new ExternalAuthUserService(oauth2Repo, userRepo, tenantRepo);
      }).toThrow('JWT-SECRET environment variable is not set');
    });

    it('initializes successfully when JWT-SECRET is set', () => {
      process.env['JWT-SECRET'] = MOCK_JWT_SECRET;

      expect(() => {
        new ExternalAuthUserService(oauth2Repo, userRepo, tenantRepo);
      }).not.toThrow();
    });
  });

  describe('externalAuthUrl', () => {
    it('returns auth URL with generated state', async () => {
      const mockAuthResponse: AuthUrlResponse = {
        authUrl: 'https://auth.example.com/oauth/authorize?state=test-state',
      };

      oauth2Repo.getAuthUrl.mockResolvedValue(mockAuthResponse);

      const result = await service.externalAuthUrl();

      expect(result).toEqual({
        authUrl: mockAuthResponse.authUrl,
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
      code: 'auth-code-123',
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
      givenName: 'John',
      familyName: 'Doe',
      preferredUsername: 'johndoe',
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
      const mockTenant = createMockTenant({ name: 'admin' });

      // Set up environment variables for URL determination
      process.env['TENANT-TYPE'] = 'admin';
      process.env['ADMIN-URL'] = 'https://admin.example.com';
      process.env['AGENCY-URL'] = 'https://agency.example.com';

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);
      tenantRepo.getById.mockResolvedValue(mockTenant);

      const result = await service.handleCallback(mockCodePayload);

      expect(result).toEqual({
        accessToken: 'mocked-token',
        email: mockUser.attributes.email,
        userId: mockUser.id.attributes.value,
        appUrl: 'https://admin.example.com',
      });

      expect(oauth2Repo.exchangeCodeForTokens).toHaveBeenCalledWith(mockCodePayload.code);
      expect(oauth2Repo.decodeIdToken).toHaveBeenCalledWith(mockExchangeResponse.idToken);
      expect(userRepo.getByAuthId).toHaveBeenCalledWith(new UUID(mockAuthUserData.sub));
      expect(tenantRepo.getById).toHaveBeenCalledWith(mockUser.attributes.tenantId);
      expect(mockJwt.sign).toHaveBeenCalledWith(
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
      const mockInactiveUser = createMockUser({
        authId: new UUID(mockAuthUserData.sub),
        isActive: false,
      });

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockInactiveUser);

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
  });

  describe('externalAuthUserCreate', () => {
    const mockCreatePayload: Oauth2CreatePayload = {
      email: 'newuser@example.com',
      password: 'securepassword123',
      firstName: 'Jane',
      lastName: 'Smith',
    };

    const mockCreateResponse: Oauth2CreateResponseData = {
      authId: 'new-auth-id-123',
      email: 'newuser@example.com',
    };

    it('successfully creates external auth user', async () => {
      oauth2Repo.createAuthExternalUser.mockResolvedValue(mockCreateResponse);

      const result = await service.externalAuthUserCreate(mockCreatePayload);

      expect(result).toEqual({
        authId: mockCreateResponse.authId,
        email: mockCreateResponse.email,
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
      const mockUser = createMockUser({ isActive: true });
      const mockTenant = createMockTenant({ name: 'agency' });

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

      // Set up environment variables for URL determination
      process.env['TENANT-TYPE'] = 'admin';
      process.env['ADMIN-URL'] = 'https://admin.example.com';
      process.env['AGENCY-URL'] = 'https://agency.example.com';

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);
      tenantRepo.getById.mockResolvedValue(mockTenant);

      await service.handleCallback({ code: 'test-code' });

      // Verify that the JWT was signed with the correct parameters
      expect(mockJwt.sign).toHaveBeenCalledWith(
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
});
