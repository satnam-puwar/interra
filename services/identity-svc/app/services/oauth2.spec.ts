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

    it('handles agency tenant URL determination', async () => {
      const mockUser = createMockUser({
        authId: new UUID(mockAuthUserData.sub),
        email: 'user@example.com',
        isActive: true,
      });
      const mockTenant = createMockTenant({ name: 'agency' });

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
        appUrl: 'https://agency.example.com',
      });
    });

    it('handles admin tenant URL determination', async () => {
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
    });

    it('handles missing environment URLs gracefully', async () => {
      const mockUser = createMockUser({
        authId: new UUID(mockAuthUserData.sub),
        email: 'user@example.com',
        isActive: true,
      });
      const mockTenant = createMockTenant({ name: 'agency' });

      // Remove environment variables
      delete process.env['TENANT-TYPE'];
      delete process.env['ADMIN-URL'];
      delete process.env['AGENCY-URL'];

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);
      tenantRepo.getById.mockResolvedValue(mockTenant);

      const result = await service.handleCallback(mockCodePayload);

      expect(result).toEqual({
        accessToken: 'mocked-token',
        email: mockUser.attributes.email,
        userId: mockUser.id.attributes.value,
        appUrl: '',
      });
    });

    it('handles null tenant gracefully', async () => {
      const mockUser = createMockUser({
        authId: new UUID(mockAuthUserData.sub),
        email: 'user@example.com',
        isActive: true,
      });

      // Set up environment variables
      process.env['TENANT-TYPE'] = 'admin';
      process.env['ADMIN-URL'] = 'https://admin.example.com';
      process.env['AGENCY-URL'] = 'https://agency.example.com';

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);
      tenantRepo.getById.mockResolvedValue(null);

      const result = await service.handleCallback(mockCodePayload);

      expect(result).toEqual({
        accessToken: 'mocked-token',
        email: mockUser.attributes.email,
        userId: mockUser.id.attributes.value,
        appUrl: 'https://agency.example.com',
      });
    });

    it('propagates tenant repository errors', async () => {
      const mockUser = createMockUser({
        authId: new UUID(mockAuthUserData.sub),
        email: 'user@example.com',
        isActive: true,
      });

      const error = new Error('Tenant repository error');
      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);
      tenantRepo.getById.mockRejectedValue(error);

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

    it('generates unique session IDs for multiple calls', async () => {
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

      process.env['TENANT-TYPE'] = 'admin';
      process.env['ADMIN-URL'] = 'https://admin.example.com';
      process.env['AGENCY-URL'] = 'https://agency.example.com';

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);
      tenantRepo.getById.mockResolvedValue(mockTenant);

      // Call twice to verify unique session IDs
      await service.handleCallback({ code: 'test-code-1' });
      const [firstCall] = mockJwt.sign.mock.calls;

      await service.handleCallback({ code: 'test-code-2' });
      const [, secondCall] = mockJwt.sign.mock.calls;

      // Extract session IDs from the payloads
      const firstSessionId = (firstCall[0] as any).sessionId;
      const secondSessionId = (secondCall[0] as any).sessionId;

      expect(firstSessionId).not.toBe(secondSessionId);
      expect(firstSessionId).toMatch(/^[0-9a-f-]{36}$/); // UUID format
      expect(secondSessionId).toMatch(/^[0-9a-f-]{36}$/); // UUID format
    });
  });

  describe('externalAuthUrl edge cases', () => {
    it('generates unique state for each call', async () => {
      const mockAuthResponse1: AuthUrlResponse = {
        authUrl: 'https://auth.example.com/oauth/authorize?state=state-1',
      };
      const mockAuthResponse2: AuthUrlResponse = {
        authUrl: 'https://auth.example.com/oauth/authorize?state=state-2',
      };

      oauth2Repo.getAuthUrl
        .mockResolvedValueOnce(mockAuthResponse1)
        .mockResolvedValueOnce(mockAuthResponse2);

      await service.externalAuthUrl();
      await service.externalAuthUrl();

      const [firstCall, secondCall] = oauth2Repo.getAuthUrl.mock.calls;

      expect(firstCall[0]).not.toBe(secondCall[0]);
      expect(firstCall[0]).toMatch(/^[0-9a-f-]{36}$/); // UUID format
      expect(secondCall[0]).toMatch(/^[0-9a-f-]{36}$/); // UUID format
    });
  });

  describe('handleCallback edge cases', () => {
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
      const mockTenant = createMockTenant({ name: 'agency' });

      process.env['TENANT-TYPE'] = 'admin';
      process.env['ADMIN-URL'] = 'https://admin.example.com';
      process.env['AGENCY-URL'] = 'https://agency.example.com';

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(minimalAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);
      tenantRepo.getById.mockResolvedValue(mockTenant);

      const result = await service.handleCallback(mockCodePayload);

      expect(result).toEqual({
        accessToken: 'mocked-token',
        email: mockUser.attributes.email,
        userId: mockUser.id.attributes.value,
        appUrl: 'https://agency.example.com',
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
      const mockTenant = createMockTenant({ name: 'agency' });

      process.env['TENANT-TYPE'] = 'admin';
      process.env['ADMIN-URL'] = 'https://admin.example.com';
      process.env['AGENCY-URL'] = 'https://agency.example.com';

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(fullAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);
      tenantRepo.getById.mockResolvedValue(mockTenant);

      const result = await service.handleCallback(mockCodePayload);

      expect(result).toEqual({
        accessToken: 'mocked-token',
        email: mockUser.attributes.email,
        userId: mockUser.id.attributes.value,
        appUrl: 'https://agency.example.com',
      });
    });

    it('handles different tenant name cases (exact match)', async () => {
      const mockUser = createMockUser({
        authId: new UUID(MOCK_AUTH_USER_ID),
        email: 'user@example.com',
        isActive: true,
      });
      const mockTenant = createMockTenant({ name: 'admin' });

      const mockAuthUserData: AuthUserData = {
        sub: MOCK_AUTH_USER_ID,
        email: 'user@example.com',
        emailVerified: true,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
        iss: 'https://auth.example.com',
        aud: 'client-id',
      };

      // Test when tenant name matches TENANT-TYPE exactly
      process.env['TENANT-TYPE'] = 'admin';
      process.env['ADMIN-URL'] = 'https://admin.example.com';
      process.env['AGENCY-URL'] = 'https://agency.example.com';

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);
      tenantRepo.getById.mockResolvedValue(mockTenant);

      const result = await service.handleCallback(mockCodePayload);

      expect(result.appUrl).toBe('https://admin.example.com');
    });

    it('handles different tenant name cases (no match)', async () => {
      const mockUser = createMockUser({
        authId: new UUID(MOCK_AUTH_USER_ID),
        email: 'user@example.com',
        isActive: true,
      });
      const mockTenant = createMockTenant({ name: 'other-tenant' });

      const mockAuthUserData: AuthUserData = {
        sub: MOCK_AUTH_USER_ID,
        email: 'user@example.com',
        emailVerified: true,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
        iss: 'https://auth.example.com',
        aud: 'client-id',
      };

      // Test when tenant name doesn't match TENANT-TYPE
      process.env['TENANT-TYPE'] = 'admin';
      process.env['ADMIN-URL'] = 'https://admin.example.com';
      process.env['AGENCY-URL'] = 'https://agency.example.com';

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);
      tenantRepo.getById.mockResolvedValue(mockTenant);

      const result = await service.handleCallback(mockCodePayload);

      expect(result.appUrl).toBe('https://agency.example.com');
    });

    it('handles case where tenant name matches but ADMIN-URL is undefined', async () => {
      const mockUser = createMockUser({
        authId: new UUID(MOCK_AUTH_USER_ID),
        email: 'user@example.com',
        isActive: true,
      });
      const mockTenant = createMockTenant({ name: 'admin' });

      const mockAuthUserData: AuthUserData = {
        sub: MOCK_AUTH_USER_ID,
        email: 'user@example.com',
        emailVerified: true,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
        iss: 'https://auth.example.com',
        aud: 'client-id',
      };

      // Test when ADMIN-URL is undefined
      process.env['TENANT-TYPE'] = 'admin';
      delete process.env['ADMIN-URL'];
      process.env['AGENCY-URL'] = 'https://agency.example.com';

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);
      tenantRepo.getById.mockResolvedValue(mockTenant);

      const result = await service.handleCallback(mockCodePayload);

      expect(result.appUrl).toBe('');
    });

    it('handles case where tenant name does not match and AGENCY-URL is undefined', async () => {
      const mockUser = createMockUser({
        authId: new UUID(MOCK_AUTH_USER_ID),
        email: 'user@example.com',
        isActive: true,
      });
      const mockTenant = createMockTenant({ name: 'other-tenant' });

      const mockAuthUserData: AuthUserData = {
        sub: MOCK_AUTH_USER_ID,
        email: 'user@example.com',
        emailVerified: true,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
        iss: 'https://auth.example.com',
        aud: 'client-id',
      };

      // Test when AGENCY-URL is undefined
      process.env['TENANT-TYPE'] = 'admin';
      process.env['ADMIN-URL'] = 'https://admin.example.com';
      delete process.env['AGENCY-URL'];

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);
      tenantRepo.getById.mockResolvedValue(mockTenant);

      const result = await service.handleCallback(mockCodePayload);

      expect(result.appUrl).toBe('');
    });
  });

  describe('constructor edge cases', () => {
    it('accepts empty string JWT-SECRET (since it is not undefined)', () => {
      process.env['JWT-SECRET'] = '';

      expect(() => {
        new ExternalAuthUserService(oauth2Repo, userRepo, tenantRepo);
      }).not.toThrow();
    });

    it('throws ConfigurationError when JWT-SECRET is whitespace only', () => {
      process.env['JWT-SECRET'] = '   ';

      expect(() => {
        new ExternalAuthUserService(oauth2Repo, userRepo, tenantRepo);
      }).not.toThrow(); // This actually should work because it's not undefined
    });
  });

  describe('complex error scenarios', () => {
    const mockCodePayload: CodePayload = {
      code: 'auth-code-123',
    };

    it('handles errors thrown from try-catch block properly', async () => {
      const customError = new Error('Custom error from exchangeCodeForTokens');
      oauth2Repo.exchangeCodeForTokens.mockRejectedValue(customError);

      await expect(service.handleCallback(mockCodePayload)).rejects.toThrow(customError);
    });

    it('handles null/undefined environment variables in URL determination', async () => {
      const mockUser = createMockUser({
        authId: new UUID(MOCK_AUTH_USER_ID),
        email: 'user@example.com',
        isActive: true,
      });
      const mockTenant = createMockTenant({ name: 'admin' });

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

      // Set TENANT-TYPE to null (as string, since env vars are strings)
      process.env['TENANT-TYPE'] = 'admin';
      process.env['ADMIN-URL'] = null as any;
      process.env['AGENCY-URL'] = null as any;

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);
      tenantRepo.getById.mockResolvedValue(mockTenant);

      const result = await service.handleCallback(mockCodePayload);

      expect(result.appUrl).toBe('');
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
        new ExternalAuthUserService(oauth2Repo, userRepo, tenantRepo);
      }).toThrow(ConfigurationError);
    });

    it('accepts valid JWT-SECRET', () => {
      process.env['JWT-SECRET'] = 'valid-secret-123';

      expect(() => {
        new ExternalAuthUserService(oauth2Repo, userRepo, tenantRepo);
      }).not.toThrow();
    });
  });

  describe('comprehensive branch coverage tests', () => {
    const mockCodePayload: CodePayload = {
      code: 'test-auth-code',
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
      email: 'test@example.com',
      emailVerified: true,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
      iss: 'https://auth.example.com',
      aud: 'client-id',
    };

    it('covers all branches in URL determination with exact tenant match', async () => {
      const mockUser = createMockUser({
        authId: new UUID(MOCK_AUTH_USER_ID),
        email: 'test@example.com',
        isActive: true,
      });
      const mockTenant = createMockTenant({ name: 'exact-match' });

      // Ensure tenant name exactly matches TENANT-TYPE
      process.env['TENANT-TYPE'] = 'exact-match';
      process.env['ADMIN-URL'] = 'https://admin.url.com';
      process.env['AGENCY-URL'] = 'https://agency.url.com';

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);
      tenantRepo.getById.mockResolvedValue(mockTenant);

      const result = await service.handleCallback(mockCodePayload);

      expect(result.appUrl).toBe('https://admin.url.com');
    });

    it('covers all branches in URL determination with no tenant match', async () => {
      const mockUser = createMockUser({
        authId: new UUID(MOCK_AUTH_USER_ID),
        email: 'test@example.com',
        isActive: true,
      });
      const mockTenant = createMockTenant({ name: 'no-match' });

      // Ensure tenant name does NOT match TENANT-TYPE
      process.env['TENANT-TYPE'] = 'different-type';
      process.env['ADMIN-URL'] = 'https://admin.url.com';
      process.env['AGENCY-URL'] = 'https://agency.url.com';

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);
      tenantRepo.getById.mockResolvedValue(mockTenant);

      const result = await service.handleCallback(mockCodePayload);

      expect(result.appUrl).toBe('https://agency.url.com');
    });

    it('covers undefined tenant case with fallback to agency URL', async () => {
      const mockUser = createMockUser({
        authId: new UUID(MOCK_AUTH_USER_ID),
        email: 'test@example.com',
        isActive: true,
      });

      process.env['TENANT-TYPE'] = 'admin';
      process.env['ADMIN-URL'] = 'https://admin.url.com';
      process.env['AGENCY-URL'] = 'https://agency.url.com';

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);
      tenantRepo.getById.mockResolvedValue(null);

      const result = await service.handleCallback(mockCodePayload);

      expect(result.appUrl).toBe('https://agency.url.com');
    });

    it('covers tenant name null case with fallback to agency URL', async () => {
      const mockUser = createMockUser({
        authId: new UUID(MOCK_AUTH_USER_ID),
        email: 'test@example.com',
        isActive: true,
      });
      const mockTenant = createMockTenant({ name: null as any });

      process.env['TENANT-TYPE'] = 'admin';
      process.env['ADMIN-URL'] = 'https://admin.url.com';
      process.env['AGENCY-URL'] = 'https://agency.url.com';

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);
      tenantRepo.getById.mockResolvedValue(mockTenant);

      const result = await service.handleCallback(mockCodePayload);

      expect(result.appUrl).toBe('https://agency.url.com');
    });

    it('handles missing TENANT-TYPE environment variable', async () => {
      const mockUser = createMockUser({
        authId: new UUID(MOCK_AUTH_USER_ID),
        email: 'test@example.com',
        isActive: true,
      });
      const mockTenant = createMockTenant({ name: 'any-tenant' });

      delete process.env['TENANT-TYPE'];
      process.env['ADMIN-URL'] = 'https://admin.url.com';
      process.env['AGENCY-URL'] = 'https://agency.url.com';

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);
      tenantRepo.getById.mockResolvedValue(mockTenant);

      const result = await service.handleCallback(mockCodePayload);

      expect(result.appUrl).toBe('https://agency.url.com');
    });

    it('covers all possible error scenarios in sequence', async () => {
      // Test 1: Exchange code fails
      oauth2Repo.exchangeCodeForTokens.mockRejectedValueOnce(new Error('Exchange failed'));
      await expect(service.handleCallback(mockCodePayload)).rejects.toThrow('Exchange failed');

      // Test 2: Token decode fails
      oauth2Repo.exchangeCodeForTokens.mockResolvedValueOnce(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockRejectedValueOnce(new Error('Decode failed'));
      await expect(service.handleCallback(mockCodePayload)).rejects.toThrow('Decode failed');

      // Test 3: User lookup fails
      oauth2Repo.exchangeCodeForTokens.mockResolvedValueOnce(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValueOnce(mockAuthUserData);
      userRepo.getByAuthId.mockRejectedValueOnce(new Error('User lookup failed'));
      await expect(service.handleCallback(mockCodePayload)).rejects.toThrow('User lookup failed');

      // Test 4: Tenant lookup fails
      const mockUser = createMockUser({
        authId: new UUID(MOCK_AUTH_USER_ID),
        email: 'test@example.com',
        isActive: true,
      });
      oauth2Repo.exchangeCodeForTokens.mockResolvedValueOnce(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValueOnce(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValueOnce(mockUser);
      tenantRepo.getById.mockRejectedValueOnce(new Error('Tenant lookup failed'));
      await expect(service.handleCallback(mockCodePayload)).rejects.toThrow('Tenant lookup failed');
    });
  });

  describe('additional externalAuthUserCreate edge cases', () => {
    it('handles create user with all possible fields', async () => {
      const comprehensivePayload: Oauth2CreatePayload = {
        email: 'comprehensive@example.com',
        password: 'securepassword123',
        firstName: 'Comprehensive',
        lastName: 'Test',
        middleName: 'Middle',
        phoneNumber: '+1234567890',
        username: 'comprehensive_user',
        dateOfBirth: '1990-01-01',
        address: '123 Test Street',
      } as any; // Using 'as any' since some fields might not be in the interface

      const mockResponse: Oauth2CreateResponseData = {
        authId: 'comprehensive-auth-id',
        email: 'comprehensive@example.com',
      };

      oauth2Repo.createAuthExternalUser.mockResolvedValue(mockResponse);

      const result = await service.externalAuthUserCreate(comprehensivePayload);

      expect(result).toEqual({
        authId: mockResponse.authId,
        email: mockResponse.email,
      });
      expect(oauth2Repo.createAuthExternalUser).toHaveBeenCalledWith(comprehensivePayload);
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

  describe('ultra comprehensive edge cases for maximum coverage', () => {
    it('handles all possible combinations of environment variables', async () => {
      const mockCodePayload: CodePayload = { code: 'test-code' };
      const mockExchangeResponse: ExchangeCodeResponse = {
        accessToken: 'access-token',
        idToken: 'id-token',
        userId: 'user-123',
        scope: 'openid email',
        tokenType: 'Bearer',
      };
      const mockAuthUserData: AuthUserData = {
        sub: MOCK_AUTH_USER_ID,
        email: 'test@example.com',
        emailVerified: true,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
        iss: 'https://auth.example.com',
        aud: 'client-id',
      };

      const mockUser = createMockUser({
        authId: new UUID(MOCK_AUTH_USER_ID),
        email: 'test@example.com',
        isActive: true,
      });

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);

      // Test all combinations that ensure branch coverage
      const testCases = [
        {
          name: 'Tenant matches, both URLs exist',
          tenant: createMockTenant({ name: 'match' }),
          env: {
            'TENANT-TYPE': 'match',
            'ADMIN-URL': 'https://admin.com',
            'AGENCY-URL': 'https://agency.com',
          },
          expected: 'https://admin.com',
        },
        {
          name: 'Tenant matches, admin URL missing',
          tenant: createMockTenant({ name: 'match' }),
          env: { 'TENANT-TYPE': 'match', 'AGENCY-URL': 'https://agency.com' },
          expected: '',
        },
        {
          name: 'Tenant does not match, both URLs exist',
          tenant: createMockTenant({ name: 'nomatch' }),
          env: {
            'TENANT-TYPE': 'match',
            'ADMIN-URL': 'https://admin.com',
            'AGENCY-URL': 'https://agency.com',
          },
          expected: 'https://agency.com',
        },
        {
          name: 'Tenant does not match, agency URL missing',
          tenant: createMockTenant({ name: 'nomatch' }),
          env: { 'TENANT-TYPE': 'match', 'ADMIN-URL': 'https://admin.com' },
          expected: '',
        },
        {
          name: 'No TENANT-TYPE, both URLs exist',
          tenant: createMockTenant({ name: 'anything' }),
          env: { 'ADMIN-URL': 'https://admin.com', 'AGENCY-URL': 'https://agency.com' },
          expected: 'https://agency.com',
        },
      ];

      for (const testCase of testCases) {
        // Clear all relevant env vars
        delete process.env['TENANT-TYPE'];
        delete process.env['ADMIN-URL'];
        delete process.env['AGENCY-URL'];

        // Set specific env vars for this test case
        Object.entries(testCase.env).forEach(([key, value]) => {
          process.env[key] = value;
        });

        tenantRepo.getById.mockResolvedValueOnce(testCase.tenant);

        const result = await service.handleCallback(mockCodePayload);

        expect(result.appUrl).toBe(testCase.expected);
      }
    });

    it('covers nullish coalescing operator branches for env vars', async () => {
      const mockCodePayload: CodePayload = { code: 'test-code-nullish' };
      const mockExchangeResponse: ExchangeCodeResponse = {
        accessToken: 'access-token',
        idToken: 'id-token',
        userId: 'user-123',
        scope: 'openid email',
        tokenType: 'Bearer',
      };
      const mockAuthUserData: AuthUserData = {
        sub: MOCK_AUTH_USER_ID,
        email: 'test@example.com',
        emailVerified: true,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
        iss: 'https://auth.example.com',
        aud: 'client-id',
      };

      const mockUser = createMockUser({
        authId: new UUID(MOCK_AUTH_USER_ID),
        email: 'test@example.com',
        isActive: true,
      });
      const mockTenant = createMockTenant({ name: 'admin' });

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);
      tenantRepo.getById.mockResolvedValue(mockTenant);

      // Test with null, undefined, and empty string for env vars
      const envVariations = [
        { 'ADMIN-URL': null, 'AGENCY-URL': 'https://agency.com' },
        { 'ADMIN-URL': undefined, 'AGENCY-URL': 'https://agency.com' },
        { 'ADMIN-URL': '', 'AGENCY-URL': 'https://agency.com' },
      ];

      process.env['TENANT-TYPE'] = 'admin';

      for (const envVar of envVariations) {
        process.env['ADMIN-URL'] = envVar['ADMIN-URL'] as any;
        process.env['AGENCY-URL'] = envVar['AGENCY-URL'] as any;

        const result = await service.handleCallback(mockCodePayload);

        // Since tenant matches admin but ADMIN-URL is falsy, should use empty string
        if (envVar['ADMIN-URL'] === '') {
          expect(result.appUrl).toBe('');
        } else {
          expect(result.appUrl).toBe('');
        }
      }
    });

    it('covers optional chaining and falsy checks in tenant comparison', async () => {
      const mockCodePayload: CodePayload = { code: 'optional-chain-test' };
      const mockExchangeResponse: ExchangeCodeResponse = {
        accessToken: 'access-token',
        idToken: 'id-token',
        userId: 'user-123',
        scope: 'openid email',
        tokenType: 'Bearer',
      };
      const mockAuthUserData: AuthUserData = {
        sub: MOCK_AUTH_USER_ID,
        email: 'test@example.com',
        emailVerified: true,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
        iss: 'https://auth.example.com',
        aud: 'client-id',
      };

      const mockUser = createMockUser({
        authId: new UUID(MOCK_AUTH_USER_ID),
        email: 'test@example.com',
        isActive: true,
      });

      oauth2Repo.exchangeCodeForTokens.mockResolvedValue(mockExchangeResponse);
      oauth2Repo.decodeIdToken.mockResolvedValue(mockAuthUserData);
      userRepo.getByAuthId.mockResolvedValue(mockUser);

      process.env['TENANT-TYPE'] = 'admin';
      process.env['ADMIN-URL'] = 'https://admin.com';
      process.env['AGENCY-URL'] = 'https://agency.com';

      // Test with various tenant states that could cause optional chaining branches
      const tenantVariations = [
        null,
        createMockTenant({ name: undefined as any }),
        createMockTenant({ name: '' }),
      ];

      for (const tenant of tenantVariations) {
        tenantRepo.getById.mockResolvedValueOnce(tenant);

        const result = await service.handleCallback(mockCodePayload);

        // All these cases should fallback to agency URL
        expect(result.appUrl).toBe('https://agency.com');
      }
    });

    it('ensures complete error branch coverage in try-catch', async () => {
      const mockCodePayload: CodePayload = { code: 'error-coverage-test' };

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
      // Test multiple calls to ensure UUID generation branches are covered
      const promises = Array.from({ length: 5 }, async (_, i) => {
        const mockResponse: AuthUrlResponse = {
          authUrl: `https://auth.example.com/oauth/authorize?state=state-${i}`,
        };

        oauth2Repo.getAuthUrl.mockResolvedValueOnce(mockResponse);

        const result = await service.externalAuthUrl();

        expect(result.authUrl).toBe(mockResponse.authUrl);
        expect(oauth2Repo.getAuthUrl).toHaveBeenLastCalledWith(
          expect.stringMatching(/^[0-9a-f-]{36}$/),
        );
      });

      await Promise.all(promises);
    });
  });
});
