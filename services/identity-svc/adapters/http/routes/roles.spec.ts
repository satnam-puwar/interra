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
      getRoleById: vi.fn(),
      getRolesPaginated: vi.fn(),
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
      user2FaService: {} as any,
      staffService: {} as any,
      passwordPolicy: {} as any,
      defaultPasswordPolicy: {} as any,
      invitationService: {} as any,
      termsAndConditionsService: {} as any,
      notificationService: {} as any,
      staffTenantRepo: {} as any,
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

  describe('GET /roles/:id', () => {
    it('returns role by id for tenant (default, with empty permissions)', async () => {
      const role = buildMockRole();
      mockRoleService.getRoleById.mockResolvedValue({ role, permissions: [] });
      const res = await fastify.inject({
        method: 'GET',
        url: `/roles/${role.id.attributes.value}`,
      });
      expect(res.statusCode).toBe(200);
      const dto = JSON.parse(res.body);
      expect(dto).toHaveProperty('id', role.id.attributes.value);
      expect(dto).toHaveProperty('attributes');
      expect(dto).toHaveProperty('permissions');
      expect(dto.permissions).toEqual([]);
      expect(dto.attributes).toMatchObject({
        name: 'Admin',
        description: 'Administrator role',
        moduleId: fixedModuleId.attributes.value,
        isActive: true,
      });
    });

    it('returns role by id with permissions when permissions exist', async () => {
      const role = buildMockRole();
      const mockPermissions = [
        {
          id: new UUID(),
          name: 'read:users',
          description: 'Read users permission',
          isActive: true,
          createdAt: new Date('2024-01-01T00:00:00.000Z'),
          updatedAt: new Date('2024-01-01T00:00:00.000Z'),
          createdBy: fixedUserId,
          updatedBy: fixedUserId,
        },
        {
          id: new UUID(),
          name: 'write:users',
          description: 'Write users permission',
          isActive: true,
          createdAt: new Date('2024-01-01T00:00:00.000Z'),
          updatedAt: new Date('2024-01-01T00:00:00.000Z'),
          createdBy: fixedUserId,
          updatedBy: fixedUserId,
        },
      ];
      mockRoleService.getRoleById.mockResolvedValue({
        role,
        permissions: mockPermissions,
      });

      const res = await fastify.inject({
        method: 'GET',
        url: `/roles/${role.id.attributes.value}`,
      });

      expect(res.statusCode).toBe(200);
      const dto = JSON.parse(res.body);
      expect(dto).toHaveProperty('id', role.id.attributes.value);
      expect(dto).toHaveProperty('permissions');
      expect(dto.permissions).toHaveLength(2);
      expect(dto.permissions[0]).toMatchObject({
        id: mockPermissions[0].id.attributes.value,
        name: 'read:users',
        description: 'Read users permission',
        isActive: true,
      });
      expect(dto.permissions[1]).toMatchObject({
        id: mockPermissions[1].id.attributes.value,
        name: 'write:users',
        description: 'Write users permission',
        isActive: true,
      });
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
      mockRoleService.getRoleById.mockResolvedValue({ role, permissions: [] });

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

  describe('GET /roles', () => {
    it('returns paginated, sorted, and filtered roles', async () => {
      const role1 = buildMockRole({ name: 'Alpha', isActive: true });
      const role3 = buildMockRole({ name: 'Gamma', isActive: true });
      mockRoleService.getRolesPaginated = vi.fn().mockResolvedValue({
        roles: [role1, role3],
        pagination: { total: 2, page: 1, limit: 2 },
      });
      const res = await fastify.inject({
        method: 'GET',
        url: '/roles?page=1&limit=2&sortBy=name&sortDir=asc&isActive=true&search=ma',
      });
      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(Array.isArray(body.roles)).toBe(true);
      expect(body.roles).toHaveLength(2);
      expect(body.pagination).toEqual({ total: 2, page: 1, limit: 2 });
      expect(mockRoleService.getRolesPaginated).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 1,
          limit: 2,
          sortBy: 'name',
          sortDir: 'asc',
          isActive: true,
          search: 'ma',
          tenantId: expect.any(UUID),
        }),
        expect.objectContaining({
          authenticated: true,
          userId: expect.any(UUID),
          tenantId: expect.any(UUID),
        }),
      );
    });
  });
});
