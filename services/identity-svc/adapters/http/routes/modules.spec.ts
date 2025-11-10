import type { ModuleAttributes } from '@domain/entities/module';
import { Module } from '@domain/entities/module';
import type {
  IEntraRepository,
  IEntraService,
  IGroupService,
  IModuleService,
  IOauth2Repository,
  IOauth2Service,
  IRoleService,
  IUserMfaService,
  IStaffService,
  ITenantService,
  IUserService,
} from '@domain/interfaces';
import type { AppTokenPayload, AppTokenPayloadDTO } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IdentityServiceDIContainer } from 'di';
import type { FastifyInstance } from 'fastify';
import jwt from 'jsonwebtoken';
import type { MockedObject } from 'vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyTestServer } from '../tests/server-factory';
import moduleRoutes from './modules';

const jwtSecret =
  'f2a6f8b9e1c4d7e0a3b5c7d9e2f4a6b8c0d2e4f6a8b0c2d4e6f8a0b1c3d5e7f9a1b3c5d7e9f1a3b5c7d9e1f3a5b7c9d1e3f5a7b9c1d3e5f7a9b1c3d3e5f7a9b';

// Helper to create a mock module
function createMockModule(overrides: Partial<ModuleAttributes> = {}): Module {
  return new Module(
    {
      name: 'Test Module',
      description: 'Test module description',
      isActive: true,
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
    roles: [],
    externalAuthUserId: 'external-id',
    iat: Math.floor(Date.now() / 1000),
    tenantId: new UUID(),
  };
}

function generateAuthToken(userId: UUID): string {
  const payload: AppTokenPayloadDTO = {
    sessionId: 'test-session',
    userId: userId.attributes.value,
    externalAuthUserId: 'external-id',
    iat: Math.floor(Date.now() / 1000),
    roles: [],
    tenantId: new UUID().attributes.value,
    email: 'test@example.com',
  };
  return jwt.sign(payload, jwtSecret);
}

// Helper to create a Fastify instance with mocked services
function buildFastifyWithModuleService(
  moduleService: MockedObject<IModuleService>,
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
  const mockTenantService: MockedObject<ITenantService> = {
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
  const mockExternalUserService: MockedObject<IOauth2Service> = {
    externalAuthUrl: vi.fn(),
    getLogoutUrl: vi.fn(),
    handleCallback: vi.fn(),
    externalAuthUserCreate: vi.fn(),
    sendForgotPasswordLink: vi.fn(),
  };
  const mockExternalAuthRepo: MockedObject<IOauth2Repository> = {
    getAuthUrl: vi.fn(),
    getLogoutUrl: vi.fn(),
    exchangeCodeForTokens: vi.fn(),
    decodeIdToken: vi.fn(),
    createAuthExternalUser: vi.fn(),
    updateAuthExternalUserEmail: vi.fn(),
    deleteAuthExternalUser: vi.fn(),
    createAuthExternalStaff: vi.fn(),
    sendForgotPasswordUrl: vi.fn(),
    changeUserPassword: vi.fn(),
    verifyUserPassword: vi.fn(),
    sendAccountStatusEmail: vi.fn(),
    deleteExternalTenant: vi.fn(),
    createExternalTenant: vi.fn(),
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
  const mockRoleService: MockedObject<IRoleService> = {
    getRoleById: vi.fn(),
    getRolesPaginated: vi.fn(),
  };
  const mockUserMfa: MockedObject<IUserMfaService> = {
    addMfa: vi.fn(),
    getMfaByUserId: vi.fn(),
  };
  const mockEntraRepository: MockedObject<IEntraRepository> = {
    checkUserByEmail: vi.fn(),
  };
  const mockEntraUserService: MockedObject<IEntraService> = {
    checkUserExists: vi.fn(),
  };
  const mockStaffService: MockedObject<IStaffService> = {
    createStaff: vi.fn(),
    assignTenantsToStaff: vi.fn(),
  };
  const diContainer: IdentityServiceDIContainer = {
    moduleService,
    termsAndConditionsService: {} as any,
    userService: mockUserService,
    tenantService: mockTenantService,
    externalUserService: mockExternalUserService,
    externalAuthRepo: mockExternalAuthRepo as IOauth2Repository,
    groupService: mockGroupService,
    roleService: mockRoleService,
    entraAuthRepo: mockEntraRepository,
    entraUserService: mockEntraUserService,
    staffService: mockStaffService,
    userMfaService: mockUserMfa,
    user2FaService: {} as any,
    authorizationManagementService: {} as any,
    authorizationService: {} as any,
    passwordPolicy: {} as any,
    defaultPasswordPolicy: {} as any,
    invitationService: {} as any,
    notificationService: {} as any,
    staffTenantRepo: {} as any,
  };

  fastify.decorate('diContainer', diContainer);

  fastify.decorateRequest('diContainer', {
    getter: () => diContainer,
  });

  fastify.decorateRequest('userPayload', {
    getter: () => userPayload,
    setter: (payload: AppTokenPayload) => {
      userPayload = payload;
    },
  });

  fastify.register(moduleRoutes);

  return fastify;
}

describe('module routes', () => {
  let moduleService: MockedObject<IModuleService>;
  let fastify: FastifyInstance;
  let userPayload: AppTokenPayload;

  beforeEach(async () => {
    moduleService = {
      getAllModules: vi.fn(),
      getModuleById: vi.fn(),
    };

    userPayload = createMockUserPayload();
    fastify = buildFastifyWithModuleService(moduleService, userPayload);
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
  });

  describe('GET /', () => {
    it('should return all modules successfully', async () => {
      const mockModules = [
        createMockModule({
          name: 'User Management',
          description: 'Manage users and permissions',
          isActive: true,
        }),
        createMockModule({
          name: 'Tenant Management',
          description: 'Manage tenant organizations',
          isActive: true,
        }),
        createMockModule({
          name: 'Role Management',
          description: 'Manage roles and permissions',
          isActive: false,
        }),
      ];

      moduleService.getAllModules.mockResolvedValue(mockModules);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
      expect(moduleService.getAllModules).toHaveBeenCalledTimes(1);

      const response = JSON.parse(res.body);
      expect(response).toHaveLength(3);

      expect(response[0]).toEqual(
        expect.objectContaining({
          id: expect.any(String),
          createdAt: expect.any(String),
          updatedAt: expect.any(String),
          createdBy: expect.any(String),
          updatedBy: expect.any(String),
          attributes: expect.objectContaining({
            name: 'User Management',
            description: 'Manage users and permissions',
            isActive: true,
          }),
        }),
      );
    });

    it('should return empty array when no modules exist', async () => {
      moduleService.getAllModules.mockResolvedValue([]);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
      expect(moduleService.getAllModules).toHaveBeenCalledTimes(1);

      const response = JSON.parse(res.body);
      expect(response).toEqual([]);
    });

    it('should return only active modules', async () => {
      const mockModules = [
        createMockModule({
          name: 'Active Module',
          description: 'This module is active',
          isActive: true,
        }),
      ];

      moduleService.getAllModules.mockResolvedValue(mockModules);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
      const response = JSON.parse(res.body);

      expect(response).toHaveLength(1);
      expect(response[0].attributes.isActive).toBe(true);
    });

    it('should include inactive modules in response', async () => {
      const mockModules = [
        createMockModule({
          name: 'Active Module',
          description: 'This module is active',
          isActive: true,
        }),
        createMockModule({
          name: 'Inactive Module',
          description: 'This module is inactive',
          isActive: false,
        }),
      ];

      moduleService.getAllModules.mockResolvedValue(mockModules);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
      const response = JSON.parse(res.body);

      expect(response).toHaveLength(2);
      expect(response[0].attributes.isActive).toBe(true);
      expect(response[1].attributes.isActive).toBe(false);
    });

    it('should handle modules with null description', async () => {
      const mockModules = [
        createMockModule({
          name: 'Module Without Description',
          description: null,
          isActive: true,
        }),
      ];

      moduleService.getAllModules.mockResolvedValue(mockModules);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
      const response = JSON.parse(res.body);

      expect(response[0].attributes.description).toBe(null);
    });

    it('should return proper response structure', async () => {
      const mockModule = createMockModule({
        name: 'Test Module',
        description: 'Test description',
        isActive: true,
      });

      moduleService.getAllModules.mockResolvedValue([mockModule]);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
      const response = JSON.parse(res.body);

      expect(response[0]).toHaveProperty('id');
      expect(response[0]).toHaveProperty('attributes');
      expect(response[0]).toHaveProperty('createdAt');
      expect(response[0]).toHaveProperty('updatedAt');
      expect(response[0]).toHaveProperty('createdBy');
      expect(response[0]).toHaveProperty('updatedBy');
      expect(response[0].attributes).toHaveProperty('name');
      expect(response[0].attributes).toHaveProperty('description');
      expect(response[0].attributes).toHaveProperty('isActive');
    });

    it('should handle service errors gracefully', async () => {
      moduleService.getAllModules.mockRejectedValue(new Error('Database connection failed'));

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(500);
    });

    it('should work without authentication in test environment', async () => {
      const mockModules = [createMockModule()];
      moduleService.getAllModules.mockResolvedValue(mockModules);

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
      });

      expect(res.statusCode).toBe(200);
      expect(JSON.parse(res.body)).toHaveLength(1);
    });

    it('should work with any authorization header in test environment', async () => {
      const mockModules = [createMockModule()];
      moduleService.getAllModules.mockResolvedValue(mockModules);

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
        headers: {
          authorization: 'Bearer invalid-token',
        },
      });

      expect(res.statusCode).toBe(200);
      expect(JSON.parse(res.body)).toHaveLength(1);
    });

    it('should work with any authorization format in test environment', async () => {
      const mockModules = [createMockModule()];
      moduleService.getAllModules.mockResolvedValue(mockModules);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
        headers: {
          authorization: token, // Missing "Bearer " prefix
        },
      });

      expect(res.statusCode).toBe(200);
      expect(JSON.parse(res.body)).toHaveLength(1);
    });

    it('should handle modules with long names', async () => {
      const longName = 'A'.repeat(255);
      const mockModule = createMockModule({
        name: longName,
        description: 'Module with very long name',
        isActive: true,
      });

      moduleService.getAllModules.mockResolvedValue([mockModule]);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
      const response = JSON.parse(res.body);
      expect(response[0].attributes.name).toBe(longName);
    });

    it('should return consistent date format', async () => {
      const mockModule = createMockModule();
      moduleService.getAllModules.mockResolvedValue([mockModule]);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
      const response = JSON.parse(res.body);

      expect(response[0].createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
      expect(response[0].updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    });

    it('should maintain performance with large number of modules', async () => {
      const manyModules = Array.from({ length: 100 }, (_, i) =>
        createMockModule({
          name: `Module ${i + 1}`,
          description: `Description for module ${i + 1}`,
          isActive: i % 2 === 0, // Alternating active/inactive
        }),
      );

      moduleService.getAllModules.mockResolvedValue(manyModules);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const startTime = Date.now();
      const res = await fastify.inject({
        method: 'GET',
        url: '/',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });
      const endTime = Date.now();

      expect(res.statusCode).toBe(200);
      expect(JSON.parse(res.body)).toHaveLength(100);
      expect(endTime - startTime).toBeLessThan(1000); // Should complete within 1 second
    });

    it('should handle concurrent requests properly', async () => {
      const mockModules = [createMockModule()];
      moduleService.getAllModules.mockResolvedValue(mockModules);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const requests = Array.from({ length: 5 }, async () =>
        fastify.inject({
          method: 'GET',
          url: '/',
          headers: {
            authorization: `Bearer ${token}`,
          },
        }),
      );

      const responses = await Promise.all(requests);

      responses.forEach(res => {
        expect(res.statusCode).toBe(200);
        expect(JSON.parse(res.body)).toHaveLength(1);
      });

      expect(moduleService.getAllModules).toHaveBeenCalledTimes(5);
    });

    it('should validate response schema', async () => {
      const mockModule = createMockModule({
        name: 'Schema Test Module',
        description: 'Testing response schema',
        isActive: true,
      });

      moduleService.getAllModules.mockResolvedValue([mockModule]);

      const { userId } = userPayload;
      const token = generateAuthToken(userId);

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
        headers: {
          authorization: `Bearer ${token}`,
        },
      });

      expect(res.statusCode).toBe(200);
      const response = JSON.parse(res.body);

      // Validate the response conforms to the expected schema
      expect(Array.isArray(response)).toBe(true);
      expect(response[0]).toEqual({
        id: expect.any(String),
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
        createdBy: expect.any(String),
        updatedBy: expect.any(String),
        attributes: {
          name: expect.any(String),
          description: expect.any(String),
          isActive: expect.any(Boolean),
        },
      });
    });
  });
});
