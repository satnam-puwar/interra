import { describe, it, beforeEach, expect, vi } from 'vitest';
import tenantRoutes from './tenants';
import type { FastifyInstance } from 'fastify';
import { Tenant } from '@domain/entities/tenant';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { ITenantService, IOauth2Service, IOauth2Repository, IUserService } from '@domain/interfaces';
import { buildFastifyTestServer } from '../tests/server-factory';
import jwt from 'jsonwebtoken';
import { globalAuthMiddleware, type AppTokenPayload } from '@intterra/http';

const jwtSecret = 'f2a6f8b9e1c4d7e0a3b5c7d9e2f4a6b8c0d2e4f6a8b0c2d4e6f8a0b1c3d5e7f9a1b3c5d7e9f1a3b5c7d9e1f3a5b7c9d1e3f5a7b9c1d3e5f7a9b1c3d3e5f7a9b';

// Helper to create a mock tenant
function createMockTenant(overrides: Partial<Tenant['attributes']> = {}): Tenant {
  return new Tenant(
    {
      tenantName: 'Test Tenant',
      contactEmail: 'admin@testtenant.com',
      phoneNumber: '+1234567890',
      address: '123 Test Street',
      defaultRegion: 'us-east-1',
      storageLocation: 's3://test-bucket',
      isActive: true,
      createdBy: 'system',
      ...overrides,
    },
    new UUID(),
    new Date('2024-01-01T00:00:00.000Z'),
    new Date('2024-01-01T00:00:00.000Z')
  );
}


function tenantToJsonResponse(tenant: Tenant): any {
  return {
    id: {
      attributes: {
        value: tenant.id.attributes.value
      }
    },
    attributes: {
      tenantName: tenant.attributes.tenantName,
      contactEmail: tenant.attributes.contactEmail,
      phoneNumber: tenant.attributes.phoneNumber,
      address: tenant.attributes.address,
      defaultRegion: tenant.attributes.defaultRegion,
      storageLocation: tenant.attributes.storageLocation,
      isActive: tenant.attributes.isActive,
      createdBy: tenant.attributes.createdBy
    },
    createdAt: tenant.createdAt.toISOString(),
    updatedAt: tenant.updatedAt.toISOString()
  };
}

function createMockUserPayload(): AppTokenPayload {
  return {
    sessionId: 'test-session',
    userId: { attributes: { value: new UUID().attributes.value } },
    externalAuthUserId: 'external-id',
    isSystemApplicationUser: false,
    iat: Math.floor(Date.now() / 1000)
  };
}

function generateAuthToken(userId: string): string {
  return jwt.sign(
    {
      sessionId: 'test-session',
      userId: { attributes: { value: userId } },
      externalAuthUserId: 'external-id',
      isSystemApplicationUser: false,
      iat: Math.floor(Date.now() / 1000)
    },
    jwtSecret
  );
}

interface MockTenantService extends ITenantService {
  createTenant: ReturnType<typeof vi.fn>;
  getTenantById: ReturnType<typeof vi.fn>;
  updateTenantById: ReturnType<typeof vi.fn>;
  activateTenant: ReturnType<typeof vi.fn>;
  deactivateTenant: ReturnType<typeof vi.fn>;
  activateTenantModule: ReturnType<typeof vi.fn>;
  deactivateTenantModule: ReturnType<typeof vi.fn>;
  getModulesForTenant: ReturnType<typeof vi.fn>;
  searchTenantsWithModules: ReturnType<typeof vi.fn>;
}

// Helper to create a Fastify instance with mocked services
function buildFastifyWithTenantService(tenantService: MockTenantService,
  userPayload: AppTokenPayload): FastifyInstance {
  const fastify = buildFastifyTestServer();
  const mockUserService: IUserService = {
    createUser: vi.fn(),
    getUserById: vi.fn(),
    getUserByEmail: vi.fn(),
    updateUserById: vi.fn(),
    activateUser: vi.fn(),
    deactivateUser: vi.fn(),
    createUserWithRolesAndGroups: vi.fn(),
  };
  const mockExternalUserService: IOauth2Service = {
    externalAuthUrl: vi.fn(),
    handleCallback: vi.fn(),
    externalAuthUserCreate: vi.fn()
  };
  const mockExternalAuthRepo: IOauth2Repository = {
    getAuthUrl: vi.fn(),
    exchangeCodeForTokens: vi.fn(),
    decodeIdToken: vi.fn(),
    createAuthExternalUser: vi.fn()
  };

  fastify.decorate('diContainer', {
    tenantService,
    userService: mockUserService,
    externalUserService: mockExternalUserService,
    externalAuthRepo: mockExternalAuthRepo,
  });
  fastify.decorateRequest('diContainer', {
    getter: () => ({
      tenantService,
      userService: mockUserService,
      externalUserService: mockExternalUserService,
      externalAuthRepo: mockExternalAuthRepo,
    })
  });
  fastify.decorateRequest('userPayload', {
    getter: () => userPayload,
  });
  fastify.register(tenantRoutes);
  return fastify;
}

function buildFastifyWithAuthMiddleware(): FastifyInstance {
  const fastify = buildFastifyTestServer();
  const mockTenantService: MockTenantService = {
    createTenant: vi.fn(),
    getTenantById: vi.fn(),
    updateTenantById: vi.fn(),
    activateTenant: vi.fn(),
    deactivateTenant: vi.fn(),
    activateTenantModule: vi.fn(),
    deactivateTenantModule: vi.fn(),
    getModulesForTenant: vi.fn(),
    searchTenantsWithModules: vi.fn(),
  };

  const mockUserService: IUserService = {
    createUser: vi.fn(),
    getUserById: vi.fn(),
    getUserByEmail: vi.fn(),
    updateUserById: vi.fn(),
    activateUser: vi.fn(),
    deactivateUser: vi.fn(),
    createUserWithRolesAndGroups: vi.fn(),
  };
  const mockExternalUserService: IOauth2Service = {
    externalAuthUrl: vi.fn(),
    handleCallback: vi.fn(),
    externalAuthUserCreate: vi.fn()
  };
  const mockExternalAuthRepo: IOauth2Repository = {
    getAuthUrl: vi.fn(),
    exchangeCodeForTokens: vi.fn(),
    decodeIdToken: vi.fn(),
    createAuthExternalUser: vi.fn()
  };

  fastify.decorateRequest('userPayload', undefined);

  fastify.decorate('diContainer', {
    tenantService: mockTenantService,
    userService: mockUserService,
    externalUserService: mockExternalUserService,
    externalAuthRepo: mockExternalAuthRepo,
  });
  fastify.decorateRequest('diContainer', {
    getter: () => ({
      tenantService: mockTenantService,
      userService: mockUserService,
      externalUserService: mockExternalUserService,
      externalAuthRepo: mockExternalAuthRepo,
    })
  });

  fastify.addHook('onRequest', globalAuthMiddleware);
  fastify.register(tenantRoutes);
  return fastify;
}

describe('tenant routes', () => {
  let tenantService: MockTenantService;
  let fastify: FastifyInstance;
  let userPayload: AppTokenPayload;

  beforeEach(async () => {
    tenantService = {
      createTenant: vi.fn(),
      getTenantById: vi.fn(),
      updateTenantById: vi.fn(),
      activateTenant: vi.fn(),
      deactivateTenant: vi.fn(),
      activateTenantModule: vi.fn(),
      deactivateTenantModule: vi.fn(),
      getModulesForTenant: vi.fn(),
      searchTenantsWithModules: vi.fn(),
    };

    userPayload = createMockUserPayload();
    fastify = buildFastifyWithTenantService(tenantService, userPayload);
    await fastify.ready();
  });

  describe('POST /', () => {
    it('creates a tenant successfully', async () => {
      const mockTenantDTO = {
        id: new UUID().attributes.value,
        tenantName: 'Test Tenant',
        contactEmail: 'admin@testtenant.com',
        isActive: true
      };

      tenantService.createTenant.mockResolvedValue(mockTenantDTO);

      const userId = userPayload.userId.attributes.value;
      const token = generateAuthToken(userId);

      const payload = {
        tenantName: 'Test Tenant',
        contactEmail: 'admin@testtenant.com',
        address: '123 Test Street',
        phoneNumber: '+1234567890',
        defaultRegion: 'us-east-1',
        storageLocation: 's3://test-bucket',
        modules: ['module1', 'module2'],
        initialAdmin: {
          email: 'admin@testtenant.com',
          temporaryPassword: 'tempPass123',
          userName: 'admin',
          firstName: 'Admin',
          lastName: 'User'
        }
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: {
          authorization: `Bearer ${token}`
        }
      });

      expect(res.statusCode).toBe(201);
      expect(tenantService.createTenant).toHaveBeenCalledTimes(1);

      const [[callArgs]] = tenantService.createTenant.mock.calls;
      expect(callArgs).toEqual(
        expect.objectContaining({
          tenantName: 'Test Tenant',
          contactEmail: 'admin@testtenant.com',
          address: '123 Test Street',
          phoneNumber: '+1234567890',
          defaultRegion: 'us-east-1',
          storageLocation: 's3://test-bucket',
          modules: ['module1', 'module2'],
          initialAdmin: expect.objectContaining({
            email: 'admin@testtenant.com',
            userName: 'admin',
            firstName: 'Admin',
            lastName: 'User'
          }),
          createdBy: userId
        })
      );
    });

    it('creates a tenant without optional fields', async () => {
      const mockTenantDTO = {
        id: new UUID().attributes.value,
        tenantName: 'Minimal Tenant',
        contactEmail: 'contact@minimal.com',
        isActive: true
      };

      tenantService.createTenant.mockResolvedValue(mockTenantDTO);

      const userId = userPayload.userId.attributes.value;
      const token = generateAuthToken(userId);

      const payload = {
        tenantName: 'Minimal Tenant',
        contactEmail: 'contact@minimal.com',
        modules: []
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: {
          authorization: `Bearer ${token}`
        }
      });

      expect(res.statusCode).toBe(201);
      expect(tenantService.createTenant).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantName: 'Minimal Tenant',
          contactEmail: 'contact@minimal.com',
          modules: [],
          createdBy: userId
        })
      );
    });

    it('returns 401 without authentication', async () => {
      const testFastify = buildFastifyWithAuthMiddleware();
      await testFastify.ready();

      const payload = {
        tenantName: 'Test Tenant',
        contactEmail: 'admin@testtenant.com',
        modules: []
      };

      const res = await testFastify.inject({
        method: 'POST',
        url: '/',
        payload
      });

      expect(res.statusCode).toBe(401);
      expect(JSON.parse(res.body).message).toMatch(/authorization header is missing/i);
    });

    it('returns 404 if user ID is missing from token', async () => {
      const testFastify = buildFastifyWithAuthMiddleware();
      await testFastify.ready();
      const token = jwt.sign(
        {
          sessionId: 'test-session',
          externalAuthUserId: 'external-id',
          isSystemApplicationUser: false,
          iat: Math.floor(Date.now() / 1000)
        },
        jwtSecret
      );

      const payload = {
        tenantName: 'Test Tenant',
        contactEmail: 'admin@testtenant.com',
        modules: []
      };

      const res = await testFastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: {
          authorization: `Bearer ${token}`
        }
      });

      expect(res.statusCode).toBe(404);
      expect(JSON.parse(res.body).message).toMatch(/UserId not found/i);
    });

    it('validates required fields', async () => {
      const userId = userPayload.userId.attributes.value;
      const token = generateAuthToken(userId);

      const invalidPayload = {
        tenantName: 'Test Tenant'
        // Missing contactEmail and modules
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload: invalidPayload,
        headers: {
          authorization: `Bearer ${token}`
        }
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('validates email format for contactEmail', async () => {
      const userId = userPayload.userId.attributes.value;
      const token = generateAuthToken(userId);

      const payload = {
        tenantName: 'Test Tenant',
        contactEmail: 'invalid-email',
        modules: []
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: {
          authorization: `Bearer ${token}`
        }
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('validates email format for initialAdmin email', async () => {
      const userId = userPayload.userId.attributes.value;
      const token = generateAuthToken(userId);

      const payload = {
        tenantName: 'Test Tenant',
        contactEmail: 'contact@test.com',
        modules: [],
        initialAdmin: {
          email: 'invalid-email',
          temporaryPassword: 'tempPass123',
          userName: 'admin'
        }
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: {
          authorization: `Bearer ${token}`
        }
      });

      expect(res.statusCode).toBe(400);
      const error = JSON.parse(res.body);
      expect(error).toHaveProperty('message');
    });

    it('handles service errors appropriately', async () => {
      const userId = userPayload.userId.attributes.value;
      const token = generateAuthToken(userId);

      tenantService.createTenant.mockRejectedValue(new Error('Service error'));

      const payload = {
        tenantName: 'Test Tenant',
        contactEmail: 'admin@testtenant.com',
        modules: []
      };

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        payload,
        headers: {
          authorization: `Bearer ${token}`
        }
      });

      expect(res.statusCode).toBe(500);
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
      });

      expect(res.statusCode).toBe(200);
      expect(tenantService.getTenantById).toHaveBeenCalledWith(tenant.id.attributes.value);
      expect(JSON.parse(res.body)).toEqual(tenantToJsonResponse(tenant));
    });

    it('returns 404 if tenant not found', async () => {
      tenantService.getTenantById.mockResolvedValue(null);
      const tenantId = new UUID().attributes.value;

      const res = await fastify.inject({
        method: 'GET',
        url: `/${tenantId}`,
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
          id: 'module1',
          name: 'Module 1',
          description: 'First module',
          isCoreModule: true,
          isActive: true
        },
        {
          id: 'module2',
          name: 'Module 2',
          description: 'Second module',
          isCoreModule: false,
          isActive: false
        }
      ];

      tenantService.getModulesForTenant.mockResolvedValue(mockModules);

      const res = await fastify.inject({
        method: 'GET',
        url: `/${tenantId}/modules`,
      });

      expect(res.statusCode).toBe(200);
      expect(tenantService.getModulesForTenant).toHaveBeenCalledWith(tenantId);
      expect(JSON.parse(res.body)).toEqual(mockModules);
    });
  });

  describe('PUT /:tenantId/activate', () => {
    it('activates a tenant', async () => {
      const tenant = createMockTenant({ isActive: true });
      tenantService.activateTenant.mockResolvedValue(tenant);

      const res = await fastify.inject({
        method: 'PUT',
        url: `/${tenant.id.attributes.value}/activate`,
      });

      expect(res.statusCode).toBe(200);
      expect(tenantService.activateTenant).toHaveBeenCalledWith(tenant.id.attributes.value);
      expect(JSON.parse(res.body)).toEqual(tenantToJsonResponse(tenant));
    });
  });

  describe('PUT /:tenantId/deactivate', () => {
    it('deactivates a tenant', async () => {
      const tenant = createMockTenant({ isActive: false });
      tenantService.deactivateTenant.mockResolvedValue(tenant);

      const res = await fastify.inject({
        method: 'PUT',
        url: `/${tenant.id.attributes.value}/deactivate`,
      });

      expect(res.statusCode).toBe(200);
      expect(tenantService.deactivateTenant).toHaveBeenCalledWith(tenant.id.attributes.value);
      expect(JSON.parse(res.body)).toEqual(tenantToJsonResponse(tenant));
    });
  });

  describe('PUT /:tenantId/activate/:moduleId', () => {
    it('activates a tenant module', async () => {
      const tenantId = new UUID().attributes.value;
      const moduleId = 'module1';
      const mockModules = [
        {
          id: moduleId,
          name: 'Module 1',
          description: 'First module',
          isCoreModule: true,
          isActive: true
        }
      ];

      tenantService.activateTenantModule.mockResolvedValue(mockModules);

      const res = await fastify.inject({
        method: 'PUT',
        url: `/${tenantId}/activate/${moduleId}`,
      });

      expect(res.statusCode).toBe(200);
      expect(tenantService.activateTenantModule).toHaveBeenCalledWith(tenantId, moduleId);
      expect(JSON.parse(res.body)).toEqual(mockModules);
    });
  });

  describe('PUT /:tenantId/deactivate/:moduleId', () => {
    it('deactivates a tenant module', async () => {
      const tenantId = new UUID().attributes.value;
      const moduleId = 'module1';
      const mockModules = [
        {
          id: moduleId,
          name: 'Module 1',
          description: 'First module',
          isCoreModule: true,
          isActive: false
        }
      ];

      tenantService.deactivateTenantModule.mockResolvedValue(mockModules);

      const res = await fastify.inject({
        method: 'PUT',
        url: `/${tenantId}/deactivate/${moduleId}`,
      });

      expect(res.statusCode).toBe(200);
      expect(tenantService.deactivateTenantModule).toHaveBeenCalledWith(tenantId, moduleId);
      expect(JSON.parse(res.body)).toEqual(mockModules);
    });
  });

  describe('GET /', () => {
    it('returns all tenants with modules when no search query provided', async () => {
      const mockTenants = [
        {
          tenantId: new UUID().attributes.value,
          tenantName: 'Tenant 1',
          modules: [
            {
              moduleId: 'module1',
              name: 'Module 1',
              description: 'First module',
              isCoreModule: true,
              isActive: true
            }
          ]
        },
        {
          tenantId: new UUID().attributes.value,
          tenantName: 'Tenant 2',
          modules: [
            {
              moduleId: 'module2',
              name: 'Module 2',
              description: 'Second module',
              isCoreModule: false,
              isActive: false
            }
          ]
        }
      ];

      tenantService.searchTenantsWithModules.mockResolvedValue(mockTenants);

      const res = await fastify.inject({
        method: 'GET',
        url: '/',
      });

      expect(res.statusCode).toBe(200);
      expect(tenantService.searchTenantsWithModules).toHaveBeenCalledWith('');
      expect(JSON.parse(res.body)).toEqual(mockTenants);
    });

    it('returns filtered tenants when search query provided', async () => {
      const searchQuery = 'test';
      const mockTenants = [
        {
          tenantId: new UUID().attributes.value,
          tenantName: 'Test Tenant',
          modules: []
        }
      ];

      tenantService.searchTenantsWithModules.mockResolvedValue(mockTenants);

      const res = await fastify.inject({
        method: 'GET',
        url: `/?search=${searchQuery}`,
      });

      expect(res.statusCode).toBe(200);
      expect(tenantService.searchTenantsWithModules).toHaveBeenCalledWith(searchQuery);
      expect(JSON.parse(res.body)).toEqual(mockTenants);
    });

    it('handles empty search results', async () => {
      tenantService.searchTenantsWithModules.mockResolvedValue([]);

      const res = await fastify.inject({
        method: 'GET',
        url: '/?search=nonexistent',
      });

      expect(res.statusCode).toBe(200);
      expect(JSON.parse(res.body)).toEqual([]);
    });
  });
});