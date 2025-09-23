import type { IRoleService } from '@domain/interfaces/role-service';
import type { Principal } from '@intterra/authz';
import type { AppTokenPayload } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyInstance } from 'fastify';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IdentityServiceDIContainer } from '../../../di';
import { buildFastifyTestServer } from '../tests/server-factory';
import roleRoutes from './roles';

// Mock the getAuthenticatedUser function to control tenant scoping
vi.mock('@intterra/http', async () => {
  const actual = await vi.importActual('@intterra/http');
  return {
    ...actual,
    getAuthenticatedUser: vi.fn(),
  };
});

describe('role routes', () => {
  let fastify: FastifyInstance;
  let mockRoleService: MockedObject<IRoleService>;
  let mockGetAuthenticatedUser: any;
  let tenantPayload: AppTokenPayload;

  const fixedUserId = new UUID();
  const fixedTenantId = new UUID();
  const fixedModuleId = new UUID();

  const mockUserPayload: AppTokenPayload = {
    sessionId: new UUID().attributes.value,
    userId: fixedUserId,
    tenantId: fixedTenantId,
    externalAuthUserId: new UUID().attributes.value,
    iat: Math.floor(Date.now() / 1000),
    roles: ['administrator'],
  };

  const principal: Principal = {
    authenticated: true,
    userId: fixedUserId,
    tenantId: fixedTenantId,
  };

  function buildMockRole(overrides: Partial<any> = {}): any {
    return {
      id: { attributes: { value: new UUID().attributes.value } },
      createdAt: new Date('2024-01-01T00:00:00.000Z'),
      updatedAt: new Date('2024-01-01T00:00:00.000Z'),
      createdBy: fixedUserId,
      updatedBy: fixedUserId,
      attributes: {
        name: 'Admin',
        description: 'Administrator role',
        moduleId: fixedModuleId,
        isActive: true,
        ...overrides,
      },
    };
  }

  beforeEach(async () => {
    mockRoleService = {
      getRolesByTenantId: vi.fn(),
      getRoleById: vi.fn(),
    };

    tenantPayload = {
      sessionId: 'session-123',
      userId: fixedUserId,
      externalAuthUserId: 'external-auth-123',
      iat: Math.floor(Date.now() / 1000),
      tenantId: fixedTenantId,
      roles: ['user'],
    };

    const { getAuthenticatedUser } = await import('@intterra/http');
    mockGetAuthenticatedUser = getAuthenticatedUser as any;
    mockGetAuthenticatedUser.mockReturnValue(tenantPayload);

    const di: IdentityServiceDIContainer = {
      externalUserService: {} as any,
      externalAuthRepo: {} as any,
      tenantService: {} as any,
      userService: {} as any,
      groupService: {} as any,
      entraUserService: {} as any,
      entraAuthRepo: {} as any,
      roleService: mockRoleService,
      authorizationService: {} as any,
      authorizationManagementService: {} as any,
      moduleService: {} as any,
      userMfaService: {} as any,
      staffService: {} as any,
      invitationService: {} as any,
      termsAndConditionsService: {} as any,
      notificationService: {} as any,
    };

    fastify = buildFastifyTestServer();
    fastify.decorate('diContainer', di);

    // simulate an authenticated user
    fastify.addHook('preHandler', async (request, _) => {
      request.userPayload = mockUserPayload;
      request.principal = principal;
    });

    fastify.register(roleRoutes, { prefix: '/roles' }); // ensure route prefix for clarity
    await fastify.ready();
  });

  describe('GET /roles', () => {
    it('returns roles for tenant', async () => {
      const role1 = buildMockRole();
      const role2 = buildMockRole({
        name: 'Viewer',
        description: null,
        isActive: false,
      });
      mockRoleService.getRolesByTenantId.mockResolvedValue([role1, role2]);

      const res = await fastify.inject({ method: 'GET', url: '/roles' });
      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(Array.isArray(body)).toBe(true);
      expect(body).toHaveLength(2);
      expect(body[0]).toMatchObject({
        attributes: { name: 'Admin', description: 'Administrator role', isActive: true },
      });
      expect(body[1]).toMatchObject({
        attributes: { name: 'Viewer', description: null, isActive: false },
      });
      expect(mockRoleService.getRolesByTenantId).toHaveBeenCalledWith(
        fixedTenantId.attributes.value,
      );
    });

    it('returns empty array when no roles exist', async () => {
      mockRoleService.getRolesByTenantId.mockResolvedValue([]);
      const res = await fastify.inject({ method: 'GET', url: '/roles' });
      expect(res.statusCode).toBe(200);
      expect(JSON.parse(res.body)).toEqual([]);
    });

    it('structure of role DTO matches contract', async () => {
      const role = buildMockRole();
      mockRoleService.getRolesByTenantId.mockResolvedValue([role]);
      const res = await fastify.inject({ method: 'GET', url: '/roles' });
      const [dto] = JSON.parse(res.body);
      expect(dto).toHaveProperty('id');
      expect(dto).toHaveProperty('createdAt');
      expect(dto).toHaveProperty('updatedAt');
      expect(dto).toHaveProperty('createdBy');
      expect(dto).toHaveProperty('updatedBy');
      expect(dto).toHaveProperty('attributes');
      expect(dto.attributes).toEqual(
        expect.objectContaining({
          name: expect.any(String),
          description: expect.anything(),
          moduleId: expect.any(String),
          isActive: expect.any(Boolean),
        }),
      );
      // Data type assertions
      expect(typeof dto.id).toBe('string');
      expect(typeof dto.createdAt).toBe('string');
      expect(typeof dto.updatedAt).toBe('string');
      expect(typeof dto.createdBy).toBe('string');
      expect(typeof dto.updatedBy).toBe('string');
      expect(typeof dto.attributes.name).toBe('string');
      expect(typeof dto.attributes.moduleId).toBe('string');
      expect(typeof dto.attributes.isActive).toBe('boolean');
    });
  });

  describe('GET /roles/:id', () => {
    it('returns role by id for tenant', async () => {
      const role = buildMockRole();
      mockRoleService.getRoleById.mockResolvedValue(role);

      const res = await fastify.inject({
        method: 'GET',
        url: `/roles/${role.id.attributes.value}`,
      });

      expect(res.statusCode).toBe(200);
      const dto = JSON.parse(res.body);
      expect(dto).toHaveProperty('id', role.id.attributes.value);
      expect(dto).toHaveProperty('attributes');
      expect(dto.attributes).toMatchObject({
        name: 'Admin',
        description: 'Administrator role',
        moduleId: fixedModuleId.attributes.value,
        isActive: true,
      });
      expect(mockRoleService.getRoleById).toHaveBeenCalledWith(
        fixedTenantId,
        expect.any(UUID),
        principal,
      );
      const [[, passedRoleId]] = mockRoleService.getRoleById.mock.calls;
      expect(passedRoleId.attributes.value).toBe(role.id.attributes.value);
    });

    it('returns 404 when role not found', async () => {
      mockRoleService.getRoleById.mockResolvedValue(null);

      const missingId = new UUID().attributes.value;
      const res = await fastify.inject({
        method: 'GET',
        url: `/roles/${missingId}`,
      });

      expect(res.statusCode).toBe(404);
      const body = JSON.parse(res.body);
      expect(body).toMatchObject({
        statusCode: 404,
        error: 'Not Found',
        message: `Role with id ${missingId} not found`,
      });
    });

    it('structure of role DTO matches contract', async () => {
      const role = buildMockRole();
      mockRoleService.getRoleById.mockResolvedValue(role);

      const res = await fastify.inject({
        method: 'GET',
        url: `/roles/${role.id.attributes.value}`,
      });

      const dto = JSON.parse(res.body);
      expect(dto).toHaveProperty('id');
      expect(dto).toHaveProperty('createdAt');
      expect(dto).toHaveProperty('updatedAt');
      expect(dto).toHaveProperty('createdBy');
      expect(dto).toHaveProperty('updatedBy');
      expect(dto).toHaveProperty('attributes');
      expect(dto.attributes).toEqual(
        expect.objectContaining({
          name: expect.any(String),
          description: expect.anything(),
          moduleId: expect.any(String),
          isActive: expect.any(Boolean),
        }),
      );
    });
  });
});
