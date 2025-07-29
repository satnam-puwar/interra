import { describe, it, beforeEach, expect, vi } from 'vitest';
import tenantRoutes from './tenant';
import type { FastifyInstance } from 'fastify';
import { buildFastifyTestServer } from '../tests/server-factory';
import { Tenant } from '@domain/entities/tenant';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IUserService, IOauth2Service, IOauth2Repository, ITenantService } from '@domain/interfaces';
import type { TenantDTO, TenantWithModulesDTO } from '@app/dtos';
import type { Mock } from 'vitest';
import jwt from 'jsonwebtoken';

const jwtSecret = 'test-secret';
process.env.JWT_SECRET = jwtSecret;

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

// Helper to create a mock tenant
function createMockTenant(overrides: Partial<Tenant['attributes']> = {}): Tenant {
  return new Tenant(
    {
      tenantName: 'Test Tenant',
      contactEmail: 'contact@test.com',
      address: 'Test Address',
      phoneNumber: '1234567890',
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

interface MockTenantService extends Omit<ITenantService, keyof {
  createTenant: any;
  getTenantById: any;
  updateTenantById: any;
  activateTenant: any;
  deactivateTenant: any;
  activateTenantModule: any;
  deactivateTenantModule: any;
  getModulesForTenant: any;
  searchTenantsWithModules: any;
}> {
  createTenant: Mock;
  getTenantById: Mock;
  updateTenantById: Mock;
  activateTenant: Mock;
  deactivateTenant: Mock;
  activateTenantModule: Mock;
  deactivateTenantModule: Mock;
  getModulesForTenant: Mock;
  searchTenantsWithModules: Mock;
}

// Helper to create a Fastify instance with mocked DI
function buildFastifyWithTenantService(tenantService: MockTenantService): FastifyInstance {
  const fastify = buildFastifyTestServer();
  const mockUserService: IUserService = {
    createUser: vi.fn(),
    getUserById: vi.fn(),
    getUserByEmail: vi.fn(),
    updateUserById: vi.fn(),
    activateUser: vi.fn(),
    deactivateUser: vi.fn(),
    createUserWithRolesAndGroups: vi.fn()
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
    externalAuthRepo: mockExternalAuthRepo
  });
  fastify.decorateRequest('diContainer', {
    getter: () => ({
      tenantService,
      userService: mockUserService,
      externalUserService: mockExternalUserService,
      externalAuthRepo: mockExternalAuthRepo
    })
  });
  fastify.register(tenantRoutes);
  return fastify;
}

describe('tenant routes', () => {
  let tenantService: MockTenantService;
  let fastify: FastifyInstance;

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
      searchTenantsWithModules: vi.fn()
    } as MockTenantService;
    fastify = buildFastifyWithTenantService(tenantService);
    await fastify.ready();
  });

  it('POST / creates a tenant with initial admin', async () => {
    const tenant = createMockTenant();
    const tenantDTO: TenantDTO = {
      id: tenant.id.attributes.value,
      createdAt: tenant.createdAt.toISOString(),
      updatedAt: tenant.updatedAt.toISOString(),
      tenantName: tenant.tenantName,
      contactEmail: tenant.contactEmail!,
      address: tenant.address,
      phoneNumber: tenant.phoneNumber,
      defaultRegion: tenant.defaultRegion,
      storageLocation: tenant.storageLocation,
      isActive: tenant.isActive,
      createdBy: tenant.attributes.createdBy!
    };

    tenantService.createTenant.mockResolvedValue(tenantDTO);

    const userId = new UUID().attributes.value;
    const token = generateAuthToken(userId);

    const payload = {
      tenantName: 'Test Tenant',
      contactEmail: 'contact@test.com',
      modules: ['module1', 'module2'],
      address: 'Test Address',
      phoneNumber: '1234567890',
      defaultRegion: 'us-east-1',
      storageLocation: 's3://test-bucket',
      initialAdmin: {
        email: 'admin@test.com',
        temporaryPassword: 'password123',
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

  });


 

  // These endpoints are public and don't need authentication
  it('GET /:tenantId returns a tenant', async () => {
    const tenant = createMockTenant();
    tenantService.getTenantById.mockResolvedValue(tenant);

    const res = await fastify.inject({
      method: 'GET',
      url: `/${tenant.id.attributes.value}`
    });

    expect(res.statusCode).toBe(200);
  });

  it('GET /:tenantId/modules returns tenant modules', async () => {
    const modules = [
      {
        id: new UUID().attributes.value,
        name: 'Test Module',
        description: 'Test Description',
        isCoreModule: false,
        isActive: true
      }
    ];

    tenantService.getModulesForTenant.mockResolvedValue(modules);

    const res = await fastify.inject({
      method: 'GET',
      url: `/test-tenant-id/modules`
    });

    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual(modules);
  });

  it('PUT /:tenantId/activate activates a tenant', async () => {
    const tenant = createMockTenant();
    tenantService.activateTenant.mockResolvedValue(tenant);

    const userId = new UUID().attributes.value;
    const token = generateAuthToken(userId);

    const res = await fastify.inject({
      method: 'PUT',
      url: `/${tenant.id.attributes.value}/activate`,
      headers: {
        authorization: `Bearer ${token}`
      }
    });

    expect(res.statusCode).toBe(200);
  });

  it('PUT /:tenantId/deactivate deactivates a tenant', async () => {
    const tenant = createMockTenant({ isActive: false });
    tenantService.deactivateTenant.mockResolvedValue(tenant);

    const userId = new UUID().attributes.value;
    const token = generateAuthToken(userId);

    const res = await fastify.inject({
      method: 'PUT',
      url: `/${tenant.id.attributes.value}/deactivate`,
      headers: {
        authorization: `Bearer ${token}`
      }
    });

    expect(res.statusCode).toBe(200);
  });

  it('PUT /:tenantId/activate/:moduleId activates a tenant module', async () => {
    const modules = [
      {
        id: 'module1',
        name: 'Test Module',
        description: 'Test Description',
        isCoreModule: false,
        isActive: true
      }
    ];
    tenantService.activateTenantModule.mockResolvedValue(modules);

    const userId = new UUID().attributes.value;
    const token = generateAuthToken(userId);

    const res = await fastify.inject({
      method: 'PUT',
      url: `/test-tenant-id/activate/module1`,
      headers: {
        authorization: `Bearer ${token}`
      }
    });

    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual(modules);
  });

  it('PUT /:tenantId/deactivate/:moduleId deactivates a tenant module', async () => {
    const modules = [
      {
        id: 'module1',
        name: 'Test Module',
        description: 'Test Description',
        isCoreModule: false,
        isActive: false
      }
    ];
    tenantService.deactivateTenantModule.mockResolvedValue(modules);

    const userId = new UUID().attributes.value;
    const token = generateAuthToken(userId);

    const res = await fastify.inject({
      method: 'PUT',
      url: `/test-tenant-id/deactivate/module1`,
      headers: {
        authorization: `Bearer ${token}`
      }
    });

    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual(modules);
  });

  // This is a public endpoint
  it('GET / searches tenants with modules', async () => {
    const tenants: TenantWithModulesDTO[] = [{
      tenantId: new UUID().attributes.value,
      tenantName: 'Test Tenant',
      modules: [{
        moduleId: 'module1',
        name: 'Test Module',
        description: 'Test Description',
        isCoreModule: false,
        isActive: true
      }]
    }];

    tenantService.searchTenantsWithModules.mockResolvedValue(tenants);

    const res = await fastify.inject({
      method: 'GET',
      url: '/?search=test'
    });

    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual(tenants);
  });
});