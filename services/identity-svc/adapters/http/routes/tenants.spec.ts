import { transformTenantToDTO, transformUserTenantListResponseToDTO } from '@app/dtos';
import type { TenantAttributes } from '@domain/entities/tenant';
import { Tenant } from '@domain/entities/tenant';
import type {
  IEntraRepository,
  IEntraService,
  IGroupService,
  IModuleService,
  IUserMfaService,
  IOauth2Repository,
  IOauth2Service,
  IRoleService,
  IStaffService,
  ITenantService,
  IUserService,
} from '@domain/interfaces';
import { type AppTokenPayload } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyTestServer } from '../tests/server-factory';
import tenantRoutes from './tenants';

// Helper to create a mock tenant
function createMockTenant(overrides: Partial<TenantAttributes> = {}): Tenant {
  return new Tenant(
    {
      name: 'Test Tenant',
      contactEmail: 'admin@testtenant.com',
      contactNumber: '+1234567890',
      address: '123 Test Street',
      isActive: true,
      isPublic: false,
      externalAuthId: null,
      ...overrides,
    },
    {
      id: new UUID(),
      createdAt: new Date('2024-01-01T00:00:00.000Z'),
      updatedAt: new Date('2024-01-01T00:00:00.000Z'),
      createdBy: new UUID(),
      updatedBy: new UUID(),
    },
  );
}

function createMockUserPayload(): AppTokenPayload {
  return {
    sessionId: 'test-session',
    userId: new UUID(),
    externalAuthUserId: 'external-id',
    iat: Math.floor(Date.now() / 1000),
    tenantId: new UUID(),
    roles: [],
  };
}

function generateAuthToken(userId: UUID): string {
  return jwt.sign(
    {
      sessionId: 'test-session',
      userId: userId.attributes.value,
      externalAuthUserId: 'external-id',
      iat: Math.floor(Date.now() / 1000),
    },
    'test',
  );
}

// Helper to create a Fastify instance with mocked services
function buildFastifyWithTenantService(
  tenantService: MockedObject<ITenantService>,
  userPayload: AppTokenPayload,
): FastifyInstance {
  const fastify = buildFastifyTestServer();
  const mockUserService: MockedObject<IUserService> = {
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
  const mockExternalUserService: MockedObject<IOauth2Service> = {
    externalAuthUrl: vi.fn(),
    handleCallback: vi.fn(),
    externalAuthUserCreate: vi.fn(),
    getLogoutUrl: vi.fn(),
    sendForgotPasswordLink: vi.fn(),
  };
  const mockExternalAuthRepo: MockedObject<IOauth2Repository> = {
    getAuthUrl: vi.fn(),
    exchangeCodeForTokens: vi.fn(),
    decodeIdToken: vi.fn(),
    createAuthExternalUser: vi.fn(),
    updateAuthExternalUserEmail: vi.fn(),
    deleteAuthExternalUser: vi.fn(),
    getLogoutUrl: vi.fn(),
    createAuthExternalStaff: vi.fn(),
    sendForgotPasswordUrl: vi.fn(),
    verifyUserPassword: vi.fn(),
    changeUserPassword: vi.fn(),
    createExternalTenant: vi.fn(),
    sendAccountStatusEmail: vi.fn(),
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
  const mockEntraUserService: MockedObject<IEntraService> = {
    checkUserExists: vi.fn(),
  };
  const mockEntraAuthRepo: MockedObject<IEntraRepository> = {
    checkUserByEmail: vi.fn(),
  };
  const mockRoleService: MockedObject<IRoleService> = {
    getRolesPaginated: vi.fn(),
    getRoleById: vi.fn(),
  };

  const mockAuthorizationService = {
    can: vi.fn(),
    enforceOrThrow: vi.fn(),
  };

  const mockModuleService: MockedObject<IModuleService> = {
    getAllModules: vi.fn(),
    getModuleById: vi.fn(),
  };
  const mockUserMfa: MockedObject<IUserMfaService> = {
    addMfa: vi.fn(),
    getMfaByUserId: vi.fn(),
  };
  const mockStaffService: MockedObject<IStaffService> = {
    createStaff: vi.fn(),
    assignTenantsToStaff: vi.fn(),
  };
  fastify.decorate('diContainer', {
    tenantService,
    userService: mockUserService,
    externalUserService: mockExternalUserService,
    externalAuthRepo: mockExternalAuthRepo,
    groupService: mockGroupService,
    authorizationService: mockAuthorizationService,
    entraUserService: mockEntraUserService,
    entraAuthRepo: mockEntraAuthRepo,
    roleService: mockRoleService,
    authorizationManagementService: {} as any,
    moduleService: mockModuleService,
    userMfaService: mockUserMfa,
    user2FaService: {} as any, // <-- Add this line to satisfy the DI contract
    staffService: mockStaffService,
    passwordPolicy: {} as any,
    defaultPasswordPolicy: {} as any,
    invitationService: {} as any,
    termsAndConditionsService: {} as any,
    notificationService: {} as any, // <-- Add this line to satisfy the DI contract
    staffTenantRepo: {} as any,
  });

  fastify.decorateRequest('diContainer', {
    getter: () => ({
      tenantService,
      userService: mockUserService,
      externalUserService: mockExternalUserService,
      externalAuthRepo: mockExternalAuthRepo,
      groupService: mockGroupService,
      authorizationService: mockAuthorizationService,
      entraUserService: mockEntraUserService,
      entraAuthRepo: mockEntraAuthRepo,
      roleService: mockRoleService,
      authorizationManagementService: {} as any,
      moduleService: mockModuleService,
      userMfaService: mockUserMfa,
      user2FaService: {} as any, // <-- Add this line to satisfy the DI contract
      staffService: mockStaffService,
      passwordPolicy: {} as any,
      defaultPasswordPolicy: {} as any,
      invitationService: {} as any,
      termsAndConditionsService: {} as any,
      notificationService: {} as any, // <-- Add this line to satisfy the DI contract
      staffTenantRepo: {} as any,
    }),
  });
  fastify.decorateRequest('userPayload', {
    getter: () => userPayload,
  });
  // Provide a principal for routes using tenantResolutionMiddleware
  fastify.decorateRequest('principal', {
    getter: () => ({
      authenticated: true,
      userId: userPayload.userId,
      tenantId: userPayload.tenantId,
    }),
  });
  fastify.register(tenantRoutes);

  return fastify;
}

describe('tenant routes', () => {
  let tenantService: MockedObject<ITenantService>;
  let fastify: FastifyInstance;
  let userPayload: AppTokenPayload;

  beforeEach(async () => {
    tenantService = {
      createTenant: vi.fn(),
      getTenantById: vi.fn(),
      updateTenant: vi.fn(),
      setTenantStatus: vi.fn(),
      setTenantPublicStatus: vi.fn(),
      setTenantModuleStatus: vi.fn(),
      getTenantModules: vi.fn(),
      searchTenantsWithModules: vi.fn(),
      getTenantsByUserId: vi.fn(),
    };

    userPayload = createMockUserPayload();
    fastify = buildFastifyWithTenantService(tenantService, userPayload);
    await fastify.ready();
  });

  describe('POST /', () => {
    it('creates a tenant successfully', async () => {
      tenantService.createTenant.mockResolvedValue(
        transformTenantToDTO(
          createMockTenant({
            name: 'Test Tenant',
            contactEmail: 'admin@testtenant.com',
            isActive: true,
            isPublic: false,
            contactNumber: '+1234567890',
            address: '123 Test Street',
          }),
        ),
      );

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const payload = {
        name: 'Test Tenant',
        contactEmail: 'admin@testtenant.com',
        address: '123 Test Street',
        contactNumber: '+1234567890',
        modules: [new UUID().attributes.value, new UUID().attributes.value],
        initialAdmin: {
          email: 'admin@testtenant.com',
          temporaryPassword: 'tempPass123',
          username: 'admin',
          firstName: 'Admin',
          lastName: 'User',
          phoneNumber: '+1234567890',
        },
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
      expect(tenantService.createTenant).toHaveBeenCalledTimes(1);

      const [[callArgs]] = tenantService.createTenant.mock.calls;
      expect(callArgs).toEqual(expect.objectContaining(payload));
    });

    it('creates a tenant without optional fields', async () => {
      tenantService.createTenant.mockResolvedValue(
        transformTenantToDTO(
          createMockTenant({
            name: 'Minimal Tenant',
            contactEmail: 'contact@minimal.com',
            isActive: true,
            isPublic: false,
            contactNumber: '+1234567890',
            address: '123 Test Street',
          }),
        ),
      );

      const { userId } = userPayload;
      const token = generateAuthToken(userId);
      const moduleId = new UUID().attributes.value;
      const payload = {
        name: 'Minimal Tenant',
        contactEmail: 'contact@minimal.com',
        modules: [moduleId],
        initialAdmin: {
          email: 'admin@minimal.com',
          temporaryPassword: 'tempPass123',
          username: 'admin',
          firstName: 'Admin',
          lastName: 'User',
          phoneNumber: '+1234567890',
        },
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
      expect(tenantService.createTenant).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Minimal Tenant',
          contactEmail: 'contact@minimal.com',
          modules: [moduleId],
          createdBy: userId.attributes.value,
          initialAdmin: expect.objectContaining({
            email: 'admin@minimal.com',
            username: 'admin',
            firstName: 'Admin',
            lastName: 'User',
            phoneNumber: '+1234567890',
          }),
        }),
      );
    });

    it('validates required fields', async () => {
      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const invalidPayload = {
        name: 'Test Tenant',
        // Missing contactEmail and modules
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: invalidPayload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('validates email format for contactEmail', async () => {
      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const payload = {
        name: 'Test Tenant',
        contactEmail: 'invalid-email',
        modules: [],
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('validates email format for initialAdmin email', async () => {
      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const payload = {
        name: 'Test Tenant',
        contactEmail: 'contact@test.com',
        modules: [],
        initialAdmin: {
          email: 'invalid-email',
          temporaryPassword: 'tempPass123',
          username: 'admin',
        },
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });
  });

  describe('GET /:tenantId', () => {
    it('returns a tenant by id', async () => {
      const tenant = createMockTenant();
      tenantService.getTenantById.mockResolvedValue(tenant);

      const res = await fastify.inject({
        method: 'GET',
        url: `/${tenant.id.attributes.value}`,
        headers: { authorization: `Bearer ${generateAuthToken(userPayload.userId)}` },
      });

      expect(res.statusCode).toBe(200);
      expect(tenantService.getTenantById).toHaveBeenCalledWith(tenant.id.attributes.value);
      expect(JSON.parse(res.body)).toEqual(transformTenantToDTO(tenant));
    });

    it('returns 404 if tenant not found', async () => {
      tenantService.getTenantById.mockResolvedValue(null);
      const tenantId = new UUID().attributes.value;

      const res = await fastify.inject({
        method: 'GET',
        url: `/${tenantId}`,
        headers: { authorization: `Bearer ${generateAuthToken(userPayload.userId)}` },
      });

      expect(res.statusCode).toBe(404);
      expect(JSON.parse(res.body).message).toMatch(/not found/i);
    });
  });

  describe('GET /:tenantId/modules', () => {
    it('returns modules for a tenant', async () => {
      const tenantId = new UUID().attributes.value;
      const mockModules = [
        {
          id: new UUID(),
          name: 'Module 1',
          description: 'First module',
          isActive: true,
        },
        {
          id: new UUID(),
          name: 'Module 2',
          description: 'Second module',
          isActive: false,
        },
      ];

      tenantService.getTenantModules.mockResolvedValue(mockModules);

      const res = await fastify.inject({
        method: 'GET',
        url: `/${tenantId}/modules`,
        headers: { authorization: `Bearer ${generateAuthToken(userPayload.userId)}` },
      });

      expect(res.statusCode).toBe(200);
      expect(tenantService.getTenantModules).toHaveBeenCalledWith(tenantId);

      // Expected transformed response with attributes structure
      const expectedResponse = [
        {
          id: mockModules[0].id.attributes.value,
          attributes: {
            name: 'Module 1',
            description: 'First module',
            isActive: true,
          },
        },
        {
          id: mockModules[1].id.attributes.value,
          attributes: {
            name: 'Module 2',
            description: 'Second module',
            isActive: false,
          },
        },
      ];
      expect(JSON.parse(res.body)).toEqual(expectedResponse);
    });
  });

  describe('PUT /:tenantId/activate', () => {
    it('activates a tenant', async () => {
      const tenant = createMockTenant({ isActive: true });

      // Mock the service method
      tenantService.setTenantStatus.mockResolvedValue();

      const res = await fastify.inject({
        method: 'PUT',
        url: `/${tenant.id.attributes.value}/activate`,
        headers: { authorization: `Bearer ${generateAuthToken(userPayload.userId)}` },
      });

      expect(res.statusCode).toBe(204);
      expect(tenantService.setTenantStatus).toHaveBeenCalledWith(tenant.id.attributes.value, true, expect.any(String));
    });
  });

  describe('PUT /:tenantId/deactivate', () => {
    it('deactivates a tenant', async () => {
      const tenant = createMockTenant({ isActive: false });

      // Mock the service method
      tenantService.setTenantStatus.mockResolvedValue();

      const res = await fastify.inject({
        method: 'PUT',
        url: `/${tenant.id.attributes.value}/deactivate`,
        headers: { authorization: `Bearer ${generateAuthToken(userPayload.userId)}` },
      });

      expect(res.statusCode).toBe(204);
      expect(tenantService.setTenantStatus).toHaveBeenCalledWith(tenant.id.attributes.value, false, expect.any(String));
    });
  });

  describe('PUT /public', () => {
    it('enables public status for a tenant', async () => {
      // Mock the service method
      tenantService.setTenantPublicStatus.mockResolvedValue();

      const res = await fastify.inject({
        method: 'PUT',
        url: '/public',
        payload: { isPublic: true },
        headers: { authorization: `Bearer ${generateAuthToken(userPayload.userId)}` },
      });

      expect(res.statusCode).toBe(204);
      expect(tenantService.setTenantPublicStatus).toHaveBeenCalledWith(
        expect.any(String), // tenantId from userPayload
        true,
        expect.any(String), // userId from userPayload
      );
    });

    it('disables public status for a tenant', async () => {
      // Mock the service method
      tenantService.setTenantPublicStatus.mockResolvedValue();

      const res = await fastify.inject({
        method: 'PUT',
        url: '/public',
        payload: { isPublic: false },
        headers: { authorization: `Bearer ${generateAuthToken(userPayload.userId)}` },
      });

      expect(res.statusCode).toBe(204);
      expect(tenantService.setTenantPublicStatus).toHaveBeenCalledWith(
        expect.any(String), // tenantId from userPayload
        false,
        expect.any(String), // userId from userPayload
      );
    });

    it('validates isPublic field is required', async () => {
      const res = await fastify.inject({
        method: 'PUT',
        url: '/public',
        payload: {}, // Missing isPublic field
        headers: { authorization: `Bearer ${generateAuthToken(userPayload.userId)}` },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('validates isPublic field is boolean', async () => {
      const res = await fastify.inject({
        method: 'PUT',
        url: '/public',
        payload: { isPublic: 'invalid' }, // Invalid type
        headers: { authorization: `Bearer ${generateAuthToken(userPayload.userId)}` },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });
  });

  describe('PUT /:tenantId/activate/:moduleId', () => {
    it('activates a tenant module', async () => {
      const tenantId = new UUID().attributes.value;
      const moduleId = new UUID().attributes.value;

      // Mock the service method
      tenantService.setTenantModuleStatus.mockResolvedValue();

      const res = await fastify.inject({
        method: 'PUT',
        url: `/${tenantId}/activate/${moduleId}`,
        headers: {
          authorization: `Bearer ${generateAuthToken(userPayload.userId)}`,
          'x-tenant-id': userPayload.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(204);
      expect(tenantService.setTenantModuleStatus).toHaveBeenCalledWith(
        {
          tenant_id: new UUID(tenantId),
          module_id: new UUID(moduleId),
          status: true,
          actorId: expect.any(UUID),
        },
        expect.objectContaining({
          authenticated: true,
          userId: userPayload.userId,
          tenantId: userPayload.tenantId,
        }),
      );
    });
  });

  describe('PUT /:tenantId/deactivate/:moduleId', () => {
    it('deactivates a tenant module', async () => {
      const tenantId = new UUID().attributes.value;
      const moduleId = new UUID().attributes.value;

      // Mock the service method
      tenantService.setTenantModuleStatus.mockResolvedValue();

      const res = await fastify.inject({
        method: 'PUT',
        url: `/${tenantId}/deactivate/${moduleId}`,
        headers: {
          authorization: `Bearer ${generateAuthToken(userPayload.userId)}`,
          'x-tenant-id': userPayload.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(204);
      expect(tenantService.setTenantModuleStatus).toHaveBeenCalledWith(
        {
          tenant_id: new UUID(tenantId),
          module_id: new UUID(moduleId),
          status: false,
          actorId: expect.any(UUID),
        },
        expect.objectContaining({
          authenticated: true,
          userId: userPayload.userId,
          tenantId: userPayload.tenantId,
        }),
      );
    });
  });

  describe('GET /', () => {
    it('returns all tenants with modules when no search query provided', async () => {
      const tenant1 = createMockTenant({ name: 'Tenant 1' });
      const tenant2 = createMockTenant({ name: 'Tenant 2' });

      const mockResponse = {
        tenants: [
          {
            id: tenant1.id.attributes.value,
            name: tenant1.attributes.name,
            description: null,
            contactEmail: 'test1@example.com',
            isActive: true,
            isPublic: false,
            createdAt: new Date(),
            updatedAt: new Date(),
            modules: [
              {
                id: new UUID().attributes.value,
                name: 'Module 1',
                description: 'First module',
                isActive: true,
              },
            ],
          },
          {
            id: tenant2.id.attributes.value,
            name: tenant2.attributes.name,
            description: null,
            contactEmail: 'test2@example.com',
            isActive: true,
            isPublic: false,
            createdAt: new Date(),
            updatedAt: new Date(),
            modules: [
              {
                id: new UUID().attributes.value,
                name: 'Module 2',
                description: 'Second module',
                isActive: false,
              },
            ],
          },
        ],
        pagination: {
          total: 2,
          page: 1,
          limit: 20,
        },
      };

      tenantService.searchTenantsWithModules.mockResolvedValue(mockResponse);

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
        headers: { authorization: `Bearer ${generateAuthToken(userPayload.userId)}` },
      });

      expect(res.statusCode).toBe(200);
      expect(tenantService.searchTenantsWithModules).toHaveBeenCalledWith({
        pagination: { page: 1, limit: 20 },
        filters: {},
      });

      // Expected transformed response with attributes structure
      const expectedResponse = {
        tenants: [
          {
            id: tenant1.id.attributes.value,
            createdAt: mockResponse.tenants[0].createdAt.toISOString(),
            updatedAt: mockResponse.tenants[0].updatedAt.toISOString(),
            attributes: {
              name: tenant1.attributes.name,
              contactEmail: 'test1@example.com',
              contactNumber: null,
              address: null,
              isActive: true,
              isPublic: false,
              modules: [
                {
                  id: mockResponse.tenants[0].modules[0].id,
                  name: 'Module 1',
                  description: 'First module',
                  isActive: true,
                },
              ],
            },
          },
          {
            id: tenant2.id.attributes.value,
            createdAt: mockResponse.tenants[1].createdAt.toISOString(),
            updatedAt: mockResponse.tenants[1].updatedAt.toISOString(),
            attributes: {
              name: tenant2.attributes.name,
              contactEmail: 'test2@example.com',
              contactNumber: null,
              address: null,
              isActive: true,
              isPublic: false,
              modules: [
                {
                  id: mockResponse.tenants[1].modules[0].id,
                  name: 'Module 2',
                  description: 'Second module',
                  isActive: false,
                },
              ],
            },
          },
        ],
        pagination: {
          total: 2,
          page: 1,
          limit: 20,
        },
      };
      expect(JSON.parse(res.body)).toEqual(expectedResponse);
    });

    it('returns filtered tenants when search query provided', async () => {
      const searchQuery = 'test';
      const mockResponse = {
        tenants: [
          {
            id: new UUID().attributes.value,
            name: 'Test Tenant',
            description: null,
            contactEmail: 'test@example.com',
            isActive: true,
            isPublic: false,
            createdAt: new Date(),
            updatedAt: new Date(),
            modules: [],
          },
        ],
        pagination: {
          total: 1,
          page: 1,
          limit: 20,
        },
      };

      tenantService.searchTenantsWithModules.mockResolvedValue(mockResponse);

      const res = await fastify.inject({
        method: 'GET',
        url: `/?search=${searchQuery}`,
        headers: { authorization: `Bearer ${generateAuthToken(userPayload.userId)}` },
      });

      expect(res.statusCode).toBe(200);
      expect(tenantService.searchTenantsWithModules).toHaveBeenCalledWith({
        pagination: { page: 1, limit: 20 },
        filters: { search: searchQuery },
      });

      // Expected transformed response with attributes structure
      const expectedResponse = {
        tenants: [
          {
            id: mockResponse.tenants[0].id,
            createdAt: mockResponse.tenants[0].createdAt.toISOString(),
            updatedAt: mockResponse.tenants[0].updatedAt.toISOString(),
            attributes: {
              name: 'Test Tenant',
              contactEmail: 'test@example.com',
              contactNumber: null,
              address: null,
              isActive: true,
              isPublic: false,
              modules: [],
            },
          },
        ],
        pagination: {
          total: 1,
          page: 1,
          limit: 20,
        },
      };
      expect(JSON.parse(res.body)).toEqual(expectedResponse);
    });

    it('handles empty search results', async () => {
      const emptyResponse = {
        tenants: [],
        pagination: {
          total: 0,
          page: 1,
          limit: 20,
        },
      };
      tenantService.searchTenantsWithModules.mockResolvedValue(emptyResponse);

      const res = await fastify.inject({
        method: 'GET',
        url: '/?search=nonexistent',
      });

      expect(res.statusCode).toBe(200);
      expect(tenantService.searchTenantsWithModules).toHaveBeenCalledWith({
        pagination: { page: 1, limit: 20 },
        filters: { search: 'nonexistent' },
      });
      expect(JSON.parse(res.body)).toEqual(emptyResponse);
    });
  });

  // GET /user-tenants endpoint moved to staff.ts as GET /staff/:userId/tenants
  // Tests are now in staff.spec.ts
  describe.skip('GET /user-tenants (moved to staff.ts)', () => {
    it('returns tenants for a specific user', async () => {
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

      tenantService.getTenantsByUserId.mockResolvedValue(mockResponse);

      const res = await fastify.inject({
        method: 'GET',
        url: `/user-tenants?userId=${userId.attributes.value}`,
        headers: { authorization: `Bearer ${generateAuthToken(userPayload.userId)}` },
      });

      expect(res.statusCode).toBe(200);
      expect(tenantService.getTenantsByUserId).toHaveBeenCalledWith(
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

    it('returns filtered tenants for a user with search query', async () => {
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

      tenantService.getTenantsByUserId.mockResolvedValue(mockResponse);

      const res = await fastify.inject({
        method: 'GET',
        url: `/user-tenants?userId=${userId.attributes.value}&search=${searchQuery}`,
        headers: { authorization: `Bearer ${generateAuthToken(userPayload.userId)}` },
      });

      expect(res.statusCode).toBe(200);
      expect(tenantService.getTenantsByUserId).toHaveBeenCalledWith(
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

    it('handles pagination parameters', async () => {
      const userId = new UUID();
      const mockResponse = {
        tenants: [],
        pagination: {
          total: 50,
          page: 2,
          limit: 10,
        },
      };

      tenantService.getTenantsByUserId.mockResolvedValue(mockResponse);

      const res = await fastify.inject({
        method: 'GET',
        url: `/user-tenants?userId=${userId.attributes.value}&page=2&limit=10`,
        headers: { authorization: `Bearer ${generateAuthToken(userPayload.userId)}` },
      });

      expect(res.statusCode).toBe(200);
      expect(tenantService.getTenantsByUserId).toHaveBeenCalledWith(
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

    it('validates userId is required', async () => {
      const res = await fastify.inject({
        method: 'GET',
        url: '/user-tenants',
        headers: { authorization: `Bearer ${generateAuthToken(userPayload.userId)}` },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('validates userId format', async () => {
      const res = await fastify.inject({
        method: 'GET',
        url: '/user-tenants?userId=invalid-uuid',
        headers: { authorization: `Bearer ${generateAuthToken(userPayload.userId)}` },
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('handles empty results', async () => {
      const userId = new UUID();
      const emptyResponse = {
        tenants: [],
        pagination: {
          total: 0,
          page: 1,
          limit: 20,
        },
      };

      tenantService.getTenantsByUserId.mockResolvedValue(emptyResponse);

      const res = await fastify.inject({
        method: 'GET',
        url: `/user-tenants?userId=${userId.attributes.value}`,
        headers: { authorization: `Bearer ${generateAuthToken(userPayload.userId)}` },
      });

      expect(res.statusCode).toBe(200);
      expect(JSON.parse(res.body)).toEqual(emptyResponse);
    });

    it('handles isActive filter parameter', async () => {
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

      tenantService.getTenantsByUserId.mockResolvedValue(mockResponse);

      const res = await fastify.inject({
        method: 'GET',
        url: `/user-tenants?userId=${userId.attributes.value}&isActive=true`,
        headers: { authorization: `Bearer ${generateAuthToken(userPayload.userId)}` },
      });

      expect(res.statusCode).toBe(200);
      expect(tenantService.getTenantsByUserId).toHaveBeenCalledWith(
        userId,
        {
          pagination: { page: 1, limit: 20 },
          filters: { isActive: true }, // TypeBox parses boolean from query string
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

    it('handles isActive=false filter parameter', async () => {
      const userId = new UUID();
      const mockResponse = {
        tenants: [],
        pagination: {
          total: 0,
          page: 1,
          limit: 20,
        },
      };

      tenantService.getTenantsByUserId.mockResolvedValue(mockResponse);

      const res = await fastify.inject({
        method: 'GET',
        url: `/user-tenants?userId=${userId.attributes.value}&isActive=false`,
        headers: { authorization: `Bearer ${generateAuthToken(userPayload.userId)}` },
      });

      expect(res.statusCode).toBe(200);
      expect(tenantService.getTenantsByUserId).toHaveBeenCalledWith(
        userId,
        {
          pagination: { page: 1, limit: 20 },
          filters: { isActive: false }, // TypeBox parses boolean from query string
        },
        expect.objectContaining({
          authenticated: true,
          userId: userPayload.userId,
          tenantId: userPayload.tenantId,
        }),
      );
    });

    it('handles sortDir=asc parameter', async () => {
      const userId = new UUID();
      const mockResponse = {
        tenants: [],
        pagination: {
          total: 0,
          page: 1,
          limit: 20,
        },
      };

      tenantService.getTenantsByUserId.mockResolvedValue(mockResponse);

      const res = await fastify.inject({
        method: 'GET',
        url: `/user-tenants?userId=${userId.attributes.value}&sortDir=asc`,
        headers: { authorization: `Bearer ${generateAuthToken(userPayload.userId)}` },
      });

      expect(res.statusCode).toBe(200);
      expect(tenantService.getTenantsByUserId).toHaveBeenCalledWith(
        userId,
        {
          pagination: { page: 1, limit: 20 },
          filters: {},
          // sortDir alone without a sortField doesn't create a sort object
        },
        expect.objectContaining({
          authenticated: true,
          userId: userPayload.userId,
          tenantId: userPayload.tenantId,
        }),
      );
    });

    it('handles sortDir=desc parameter', async () => {
      const userId = new UUID();
      const mockResponse = {
        tenants: [],
        pagination: {
          total: 0,
          page: 1,
          limit: 20,
        },
      };

      tenantService.getTenantsByUserId.mockResolvedValue(mockResponse);

      const res = await fastify.inject({
        method: 'GET',
        url: `/user-tenants?userId=${userId.attributes.value}&sortDir=desc`,
        headers: { authorization: `Bearer ${generateAuthToken(userPayload.userId)}` },
      });

      expect(res.statusCode).toBe(200);
      expect(tenantService.getTenantsByUserId).toHaveBeenCalledWith(
        userId,
        {
          pagination: { page: 1, limit: 20 },
          filters: {},
          // sortDir alone without a sortField doesn't create a sort object
        },
        expect.objectContaining({
          authenticated: true,
          userId: userPayload.userId,
          tenantId: userPayload.tenantId,
        }),
      );
    });

    it('handles combined filters: isActive, search, and sortDir', async () => {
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

      tenantService.getTenantsByUserId.mockResolvedValue(mockResponse);

      const res = await fastify.inject({
        method: 'GET',
        url: `/user-tenants?userId=${userId.attributes.value}&isActive=true&search=${searchQuery}&sortDir=desc`,
        headers: { authorization: `Bearer ${generateAuthToken(userPayload.userId)}` },
      });

      expect(res.statusCode).toBe(200);
      expect(tenantService.getTenantsByUserId).toHaveBeenCalledWith(
        userId,
        {
          pagination: { page: 1, limit: 20 },
          filters: {
            isActive: true, // TypeBox parses boolean from query string
            search: searchQuery,
          },
          // sortDir alone without a sortField doesn't create a sort object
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
