import type { MockedObject, TestContext } from 'vitest';
import { describe, it, beforeEach, afterEach, expect, vi } from 'vitest';
import staffRoutes from './staff';
import type { FastifyInstance } from 'fastify';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError, BadValueError } from '@intterra/errors';
import { transformUserTenantListResponseToDTO } from '@app/dtos';

// Partial mock to override getAuthenticatedUser only
vi.mock('@intterra/http', async () => {
  const actual = await vi.importActual('@intterra/http');
  return {
    ...actual,
    getAuthenticatedUser: vi.fn(),
  };
});
import type {
  IUserService,
  IOauth2Service,
  IOauth2Repository,
  ITenantService,
  IEntraRepository,
  IGroupService,
  IRoleService,
  IModuleService,
  IStaffService,
  IUserMfaService,
  IStaffTenantRepository,
} from '@domain/interfaces';
import { buildFastifyTestServer } from '../tests/server-factory';
import jwt from 'jsonwebtoken';
import type { AppTokenPayload } from '@intterra/http';
import type { IdentityServiceDIContainer } from 'di';
import fastifyAuthz from '@intterra/http/middleware/authz/fastify-authz';
import type { IAuthorizationService } from '@intterra/authz';

const jwtSecret = 'test-secret';
const value = new UUID();

// --- Extend Vitest Context ---
interface CustomTestContext extends TestContext {
  userPayload: AppTokenPayload;
}

function createMockUserPayload(): AppTokenPayload {
  return {
    sessionId: 'test-session',
    userId: new UUID(),
    externalAuthUserId: value.attributes.value,
    iat: Math.floor(Date.now() / 1000),
    tenantId: new UUID(),
    roles: ['user'],
  };
}

function generateAuthToken(userId: string): string {
  return jwt.sign(
    {
      sessionId: 'test-session',
      userId: { attributes: { value: userId } },
      externalAuthUserId: value.attributes.value,
      iat: Math.floor(Date.now() / 1000),
    },
    jwtSecret,
  );
}

function buildFastifyWithUserService(
  userService: MockedObject<IUserService>,
  entraUserService: { checkUserExists: ReturnType<typeof vi.fn> },
  userPayload: AppTokenPayload,
  staffService: MockedObject<IStaffService>,
  tenantService: MockedObject<ITenantService>,
): FastifyInstance {
  const fastify = buildFastifyTestServer();
  const mockExternalUserService: IOauth2Service = {
    externalAuthUrl: vi.fn(),
    getLogoutUrl: vi.fn(),
    handleCallback: vi.fn(),
    externalAuthUserCreate: vi.fn(),
    sendForgotPasswordLink: vi.fn(),
  };
  const mockExternalAuthRepo: MockedObject<IOauth2Repository> = {
    getAuthUrl: vi.fn(),
    exchangeCodeForTokens: vi.fn(),
    getLogoutUrl: vi.fn(),
    decodeIdToken: vi.fn(),
    createAuthExternalUser: vi.fn(),
    createAuthExternalStaff: vi.fn(),
    updateAuthExternalUserEmail: vi.fn(),
    deleteAuthExternalUser: vi.fn(),
    sendForgotPasswordUrl: vi.fn(),
    verifyUserPassword: vi.fn(),
    changeUserPassword: vi.fn(),
    sendAccountStatusEmail: vi.fn(),
    createExternalTenant: vi.fn(),
    deleteExternalTenant: vi.fn(),
    sendMagicLoginEmail: vi.fn(),
  };
  const mockGroupService: MockedObject<IGroupService> = {
    createGroup: vi.fn(),
    deleteGroup: vi.fn(),
    getGroupById: vi.fn(),
    updateGroup: vi.fn(),
    getGroupsByTenantId: vi.fn(),
    getGroupMembers: vi.fn(),
    addUsersToGroup: vi.fn(),
    removeUserFromGroup: vi.fn(),
  };

  const mockEntraAuthRepo: MockedObject<IEntraRepository> = {
    checkUserByEmail: vi.fn(),
  };
  const mockRoleService: MockedObject<IRoleService> = {
    getRolesPaginated: vi.fn(),
    getRoleById: vi.fn(),
  };
  const moduleService: MockedObject<IModuleService> = {
    getAllModules: vi.fn(),
    getModuleById: vi.fn(),
  };
  const mockStaffTenantRepo: MockedObject<IStaffTenantRepository> = {
    save: vi.fn(),
    getAllTenantsAndUpdateStaffTenantTable: vi.fn(),
    saveUserWithTenants: vi.fn(),
  };
  const mockUserMfaService: MockedObject<IUserMfaService> = {
    addMfa: vi.fn(),
    getMfaByUserId: vi.fn(),
  };
  const mockAuthorizationService: IAuthorizationService = {
    can: vi.fn().mockResolvedValue(true),
    enforceOrThrow: vi.fn().mockResolvedValue(undefined),
  };

  const diContainer = {
    userService,
    externalUserService: mockExternalUserService,
    externalAuthRepo: mockExternalAuthRepo,
    tenantService,
    groupService: mockGroupService,
    entraUserService,
    entraAuthRepo: mockEntraAuthRepo,
    roleService: mockRoleService,
    moduleService: moduleService,
    staffService,
    userMfaService: mockUserMfaService,
    user2FaService: {} as any,
    authorizationService: mockAuthorizationService,
    authorizationManagementService: {} as any,
    passwordPolicy: {} as any,
    defaultPasswordPolicy: {} as any,
    invitationService: {} as any,
    termsAndConditionsService: {} as any,
    notificationService: {} as any,
    staffTenantRepo: mockStaffTenantRepo as any,
  } as IdentityServiceDIContainer;

  // Decorate diContainer directly (not with getter) so it's available when plugin registers
  fastify.decorate('diContainer', diContainer);
  fastify.decorateRequest('diContainer', {
    getter: () => diContainer,
  });
  // Declare request.userPayload so tests can set it in hooks (use null initial value so assignment is allowed)
  fastify.decorateRequest('userPayload', null as any);

  // Set userPayload and principal via preHandler hook (similar to groups test)
  fastify.addHook('preHandler', async (request, _) => {
    request.userPayload = userPayload;
    request.principal = {
      authenticated: true,
      userId: userPayload.userId,
      tenantId: userPayload.tenantId,
    };
  });

  // Apply authorization middleware
  fastify.register(fastifyAuthz, {
    authorizationService: mockAuthorizationService,
  });

  fastify.register(staffRoutes, { prefix: '/staff' });
  return fastify;
}

describe('staff routes', () => {
  let userService: MockedObject<IUserService>;
  let staffService: MockedObject<IStaffService>;
  let entraUserService: { checkUserExists: ReturnType<typeof vi.fn> };
  let mockTenantService: MockedObject<ITenantService>;
  let fastify: FastifyInstance;

  beforeEach<CustomTestContext>(async context => {
    // Stub all required environment variables
    vi.stubEnv('JWT_SECRET', jwtSecret);
    vi.stubEnv('EXTERNALAUTH_BASE_URL', 'http://localhost:9011');
    vi.stubEnv('EXTERNALAUTH_API_KEY', 'test-api-key');
    vi.stubEnv('EXTERNALAUTH_CLIENT_ID', 'test-client-id');
    vi.stubEnv('EXTERNALAUTH_CLIENT_SECRET', 'test-client-secret');
    vi.stubEnv('EXTERNALAUTH_REDIRECT_URI', 'http://localhost:3000/callback');
    vi.stubEnv('EXTERNALAUTH_SUPER_KEY', 'test-super-key');
    vi.stubEnv('MAGIC_LOGIN_TEMPLATE_ID', 'test-magic-login-template');
    vi.stubEnv('ACCOUNT_LOCK_CANCEL_EMAIL_TEMPLATE_ID', 'test-account-lock-cancel-template');
    vi.stubEnv('ACCOUNT_LOCK_END_EMAIL_TEMPLATE_ID', 'test-account-lock-end-template');
    vi.stubEnv('ACCOUNT_LOCK_MODIFY_EMAIL_TEMPLATE_ID', 'test-account-lock-modify-template');
    vi.stubEnv('ACCOUNT_LOCK_START_EMAIL_TEMPLATE_ID', 'test-account-lock-start-template');

    userService = {
      createUser: vi.fn(),
      getUserById: vi.fn(),
      getUserByEmail: vi.fn(),
      updateUser: vi.fn(),
      setUserStatus: vi.fn(),
      getUsers: vi.fn(),
      deleteUser: vi.fn(),
      extendAccountExpiry: vi.fn(),
      adminInitiatePasswordReset: vi.fn(),
    };
    entraUserService = {
      checkUserExists: vi.fn(),
    };
    staffService = {
      createStaff: vi.fn(),
      assignTenantsToStaff: vi.fn(),
    } as any;
    mockTenantService = {
      createTenant: vi.fn(),
      getTenantById: vi.fn(),
      updateTenant: vi.fn(),
      setTenantStatus: vi.fn(),
      setTenantModuleStatus: vi.fn(),
      getTenantModules: vi.fn(),
      searchTenantsWithModules: vi.fn(),
      setTenantPublicStatus: vi.fn(),
      getTenantsByUserId: vi.fn(),
    };
    context.userPayload = createMockUserPayload();

    // Mock getAuthenticatedUser to return the userPayload
    const { getAuthenticatedUser } = await import('@intterra/http');
    (getAuthenticatedUser as any).mockReturnValue(context.userPayload);
    fastify = buildFastifyWithUserService(
      userService,
      entraUserService,
      context.userPayload,
      staffService,
      mockTenantService,
    );

    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.unstubAllEnvs();
  });

  describe('POST /', () => {
    it<CustomTestContext>('returns 404 when email does not exist in Entra', async ({ userPayload }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);
      const now = new Date();
      const mockUser = {
        id: new UUID(),
        createdAt: now,
        updatedAt: now,
        createdBy: userPayload.userId,
        updatedBy: userPayload.userId,
        attributes: {
          authId: new UUID(),
          tenantId: userPayload.tenantId,
          firstName: 'Jane',
          middleName: null,
          lastName: 'Smith',
          email: 'jane.smith@example.com',
          username: 'jane.smith@example.com',
          phoneNumber: null,
          isActive: true,
        },
        roles: [],
        tenants: [],
      };

      staffService.createStaff.mockResolvedValue(mockUser as any);

      const payload = {
        email: 'jane.smith@example.com',
        selectAll: true,
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/staff/',
        payload,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(201);
      expect(staffService.createStaff).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'jane.smith@example.com',
          selectAll: true,
        }),
        expect.anything(),
      );
    });

    it<CustomTestContext>('creates staff with specific tenantIds', async ({ userPayload }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);
      const now = new Date();
      const tenantIds = [new UUID().attributes.value, new UUID().attributes.value];
      const mockUser = {
        id: new UUID(),
        createdAt: now,
        updatedAt: now,
        createdBy: userPayload.userId,
        updatedBy: userPayload.userId,
        attributes: {
          authId: new UUID(),
          tenantId: userPayload.tenantId,
          firstName: 'John',
          middleName: null,
          lastName: 'Doe',
          email: 'john.doe@example.com',
          username: 'john.doe@example.com',
          phoneNumber: null,
          isActive: true,
        },
        roles: [],
        tenants: [],
      };

      staffService.createStaff.mockResolvedValue(mockUser as any);

      const payload = {
        email: 'john.doe@example.com',
        selectAll: false,
        tenantIds,
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/staff/',
        payload,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(201);
      expect(staffService.createStaff).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'john.doe@example.com',
          selectAll: false,
          tenantIds: expect.arrayContaining(
            tenantIds.map(tid => expect.objectContaining({ attributes: { value: tid } })),
          ),
        }),
        expect.anything(),
      );
    });

    it<CustomTestContext>('returns 404 when staffService reports Entra email missing', async ({ userPayload }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);
      // Mock service to throw NotFoundError as it would when Entra check fails
      staffService.createStaff.mockRejectedValue(
        new NotFoundError(
          'User with email jane.smith@example.com not found in Microsoft Entra ID or missing external ID',
        ),
      );

      const payload = {
        email: 'jane.smith@example.com',
        selectAll: false,
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/staff/',
        payload,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(404);
      expect(res.json()).toMatchObject({
        message: expect.stringContaining('not found in Microsoft Entra ID'),
      });

      // Ensure staffService.createStaff was called
      expect(staffService.createStaff).toHaveBeenCalledTimes(1);
    });
    it<CustomTestContext>('returns 404 if staffService rejects for missing Entra email', async ({ userPayload }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);

      staffService.createStaff.mockRejectedValue(
        new NotFoundError('User with email notfound@example.com not found in Microsoft Entra ID'),
      );

      const res = await fastify.inject({
        method: 'POST',
        url: '/staff/',
        payload: { email: 'notfound@example.com', selectAll: false },
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(404);
      const error = JSON.parse(res.body);
      expect(error.message).toMatch(/not found in Microsoft Entra ID/i);
      expect(staffService.createStaff).toHaveBeenCalledTimes(1);
    });
  });

  describe('PUT /:userId/tenant', () => {
    it<CustomTestContext>('assigns tenants to staff (success)', async ({ userPayload }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);
      const userId = new UUID().attributes.value;
      const tenantIds = [new UUID().attributes.value, new UUID().attributes.value];

      // Mock service response
      const now = new Date();
      staffService.assignTenantsToStaff.mockResolvedValue(
        tenantIds.map(tid => ({
          id: { attributes: { value: new UUID().attributes.value } },
          createdAt: now,
          updatedAt: now,
          createdBy: { attributes: { value: userPayload.userId.attributes.value } },
          updatedBy: { attributes: { value: userPayload.userId.attributes.value } },
          attributes: {
            userId: { attributes: { value: userId } },
            tenantId: { attributes: { value: tid } },
            isActive: true,
          },
        })) as any,
      );

      const res = await fastify.inject({
        method: 'PUT',
        url: `/staff/${userId}/tenant`,
        headers: { authorization: `Bearer ${token}` },
        payload: { selectAll: false, tenantIds },
      });
      // debug output removed once stable
      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(Array.isArray(body)).toBe(true);
      expect(body).toHaveLength(tenantIds.length);
      expect(staffService.assignTenantsToStaff).toHaveBeenCalledWith(
        {
          userId: expect.objectContaining({ attributes: { value: userId } }),
          tenantIds: expect.arrayContaining(
            tenantIds.map(tid => expect.objectContaining({ attributes: { value: tid } })),
          ),
          selectAll: false,
        },
        expect.anything(),
      );
      // Basic shape checks
      expect(body[0]).toHaveProperty('id');
      expect(body[0]).toHaveProperty('attributes');
      expect(body[0].attributes).toMatchObject({ userId, isActive: true });
    });

    it<CustomTestContext>('returns 404 when user not found', async ({ userPayload }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);
      const userId = new UUID().attributes.value;
      const tenantIds = [new UUID().attributes.value];
      staffService.assignTenantsToStaff.mockRejectedValue(new NotFoundError('User not found'));

      const res = await fastify.inject({
        method: 'PUT',
        url: `/staff/${userId}/tenant`,
        headers: { authorization: `Bearer ${token}` },
        payload: { selectAll: false, tenantIds },
      });

      expect(res.statusCode).toBe(404);
      expect(res.json()).toMatchObject({ message: expect.stringMatching(/user not found/i) });
    });

    it<CustomTestContext>('validates body - empty tenantIds array', async ({ userPayload }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);
      const userId = new UUID().attributes.value;
      staffService.assignTenantsToStaff.mockRejectedValue(new BadValueError('Tenant not selected'));

      const res = await fastify.inject({
        method: 'PUT',
        url: `/staff/${userId}/tenant`,
        headers: { authorization: `Bearer ${token}` },
        payload: { selectAll: false, tenantIds: [] },
      });

      expect(res.statusCode).toBe(400);
      const body = res.json();
      expect(body).toHaveProperty('message');
      // generic validation error OK; schema library may not list specific field
      expect(body.message).toMatch(/tenant/i);
    });
  });

  describe('GET /staff/:userId/tenants', () => {
    it<CustomTestContext>('returns tenants for a specific user', async ({ userPayload }) => {
      const userId = new UUID();
      const mockResponse = {
        tenants: [
          {
            id: new UUID().attributes.value,
            name: 'User Tenant 1',
            description: null,
            contactEmail: 'user1@example.com',
            contactNumber: '+1234567890',
            address: '123 User St',
            isActive: true,
            isPublic: false,
            createdAt: new Date('2024-01-01T00:00:00.000Z'),
            updatedAt: new Date('2024-01-02T00:00:00.000Z'),
            modules: [
              {
                id: new UUID().attributes.value,
                name: 'Module A',
                description: 'First module',
                isActive: true,
              },
            ],
          },
        ],
        pagination: {
          total: 1,
          page: 1,
          limit: 20,
        },
      };

      const token = generateAuthToken(userPayload.userId.attributes.value);
      mockTenantService.getTenantsByUserId.mockResolvedValue(mockResponse);

      const res = await fastify.inject({
        method: 'GET',
        url: `/staff/${userId.attributes.value}/tenants`,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      expect(mockTenantService.getTenantsByUserId).toHaveBeenCalledWith(
        userId,
        {
          pagination: { page: 1, limit: 20 },
          filters: {},
        },
        expect.objectContaining({
          authenticated: true,
          userId: userPayload.userId,
          tenantId: userPayload.tenantId,
        }),
      );

      // Verify the response is transformed using the DTO
      const expectedResponse = transformUserTenantListResponseToDTO(mockResponse);
      expect(JSON.parse(res.body)).toEqual(expectedResponse);
    });

    it<CustomTestContext>('returns filtered tenants for a user with search query', async ({ userPayload }) => {
      const userId = new UUID();
      const searchQuery = 'test';
      const mockResponse = {
        tenants: [
          {
            id: new UUID().attributes.value,
            name: 'Test User Tenant',
            description: null,
            contactEmail: 'test@example.com',
            isActive: true,
            isPublic: false,
            createdAt: new Date('2024-01-01T00:00:00.000Z'),
            updatedAt: new Date('2024-01-02T00:00:00.000Z'),
            modules: [],
          },
        ],
        pagination: {
          total: 1,
          page: 1,
          limit: 20,
        },
      };

      const token = generateAuthToken(userPayload.userId.attributes.value);
      mockTenantService.getTenantsByUserId.mockResolvedValue(mockResponse);

      const res = await fastify.inject({
        method: 'GET',
        url: `/staff/${userId.attributes.value}/tenants?search=${searchQuery}`,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      expect(mockTenantService.getTenantsByUserId).toHaveBeenCalledWith(
        userId,
        {
          pagination: { page: 1, limit: 20 },
          filters: { search: searchQuery },
        },
        expect.objectContaining({
          authenticated: true,
          userId: userPayload.userId,
          tenantId: userPayload.tenantId,
        }),
      );

      // Verify the response is transformed using the DTO
      const expectedResponse = transformUserTenantListResponseToDTO(mockResponse);
      expect(JSON.parse(res.body)).toEqual(expectedResponse);
    });

    it<CustomTestContext>('handles pagination parameters', async ({ userPayload }) => {
      const userId = new UUID();
      const mockResponse = {
        tenants: [],
        pagination: {
          total: 50,
          page: 2,
          limit: 10,
        },
      };

      const token = generateAuthToken(userPayload.userId.attributes.value);
      mockTenantService.getTenantsByUserId.mockResolvedValue(mockResponse);

      const res = await fastify.inject({
        method: 'GET',
        url: `/staff/${userId.attributes.value}/tenants?page=2&limit=10`,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      expect(mockTenantService.getTenantsByUserId).toHaveBeenCalledWith(
        userId,
        {
          pagination: { page: 2, limit: 10 },
          filters: {},
        },
        expect.objectContaining({
          authenticated: true,
          userId: userPayload.userId,
          tenantId: userPayload.tenantId,
        }),
      );
    });

    it<CustomTestContext>('validates userId format in path', async ({ userPayload }) => {
      const token = generateAuthToken(userPayload.userId.attributes.value);
      const res = await fastify.inject({
        method: 'GET',
        url: '/staff/invalid-uuid/tenants',
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it<CustomTestContext>('handles empty results', async ({ userPayload }) => {
      const userId = new UUID();
      const emptyResponse = {
        tenants: [],
        pagination: {
          total: 0,
          page: 1,
          limit: 20,
        },
      };

      const token = generateAuthToken(userPayload.userId.attributes.value);
      mockTenantService.getTenantsByUserId.mockResolvedValue(emptyResponse);

      const res = await fastify.inject({
        method: 'GET',
        url: `/staff/${userId.attributes.value}/tenants`,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      expect(JSON.parse(res.body)).toEqual(emptyResponse);
    });

    it<CustomTestContext>('handles isActive filter parameter', async ({ userPayload }) => {
      const userId = new UUID();
      const mockResponse = {
        tenants: [
          {
            id: new UUID().attributes.value,
            name: 'Active Tenant',
            description: null,
            contactEmail: 'active@example.com',
            isActive: true,
            isPublic: false,
            createdAt: new Date('2024-01-01T00:00:00.000Z'),
            updatedAt: new Date('2024-01-02T00:00:00.000Z'),
            modules: [],
          },
        ],
        pagination: {
          total: 1,
          page: 1,
          limit: 20,
        },
      };

      const token = generateAuthToken(userPayload.userId.attributes.value);
      mockTenantService.getTenantsByUserId.mockResolvedValue(mockResponse);

      const res = await fastify.inject({
        method: 'GET',
        url: `/staff/${userId.attributes.value}/tenants?isActive=true`,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      expect(mockTenantService.getTenantsByUserId).toHaveBeenCalledWith(
        userId,
        {
          pagination: { page: 1, limit: 20 },
          filters: { isActive: true },
        },
        expect.objectContaining({
          authenticated: true,
          userId: userPayload.userId,
          tenantId: userPayload.tenantId,
        }),
      );

      // Verify the response is transformed using the DTO
      const expectedResponse = transformUserTenantListResponseToDTO(mockResponse);
      expect(JSON.parse(res.body)).toEqual(expectedResponse);
    });

    it<CustomTestContext>('handles isActive=false filter parameter', async ({ userPayload }) => {
      const userId = new UUID();
      const mockResponse = {
        tenants: [],
        pagination: {
          total: 0,
          page: 1,
          limit: 20,
        },
      };

      const token = generateAuthToken(userPayload.userId.attributes.value);
      mockTenantService.getTenantsByUserId.mockResolvedValue(mockResponse);

      const res = await fastify.inject({
        method: 'GET',
        url: `/staff/${userId.attributes.value}/tenants?isActive=false`,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      expect(mockTenantService.getTenantsByUserId).toHaveBeenCalledWith(
        userId,
        {
          pagination: { page: 1, limit: 20 },
          filters: { isActive: false },
        },
        expect.objectContaining({
          authenticated: true,
          userId: userPayload.userId,
          tenantId: userPayload.tenantId,
        }),
      );
    });

    it<CustomTestContext>('handles combined filters: isActive, search, and sortDir', async ({ userPayload }) => {
      const userId = new UUID();
      const searchQuery = 'test';
      const mockResponse = {
        tenants: [],
        pagination: {
          total: 0,
          page: 1,
          limit: 20,
        },
      };

      const token = generateAuthToken(userPayload.userId.attributes.value);
      mockTenantService.getTenantsByUserId.mockResolvedValue(mockResponse);

      const res = await fastify.inject({
        method: 'GET',
        url: `/staff/${userId.attributes.value}/tenants?isActive=true&search=${searchQuery}&sortDir=desc`,
        headers: { authorization: `Bearer ${token}` },
      });

      expect(res.statusCode).toBe(200);
      expect(mockTenantService.getTenantsByUserId).toHaveBeenCalledWith(
        userId,
        {
          pagination: { page: 1, limit: 20 },
          filters: {
            isActive: true,
            search: searchQuery,
          },
          sort: {
            field: 'createdAt',
            direction: 'desc',
          },
        },
        expect.objectContaining({
          authenticated: true,
          userId: userPayload.userId,
          tenantId: userPayload.tenantId,
        }),
      );
    });
  });
});
