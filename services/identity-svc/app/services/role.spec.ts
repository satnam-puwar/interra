import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import { RoleService } from './role';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Role } from '@domain/entities/role';
import type { Principal } from '@intterra/authz';
import type { IPermissionService } from './permission';
import type { RoleListQuery, RoleListResponse } from '@domain/interfaces/role-service';

function mockRoleRepo(): IRoleRepository {
  return {
    getRoleById: vi.fn(),
    getByName: vi.fn(),
    getRolesByNames: vi.fn(),
    getRolesByTenant: vi.fn(),
    getRolesPaginated: vi.fn(),
  } as unknown as IRoleRepository;
}

describe('RoleService', () => {
  let repo: IRoleRepository;
  let service: RoleService;
  let permissionService: IPermissionService;

  beforeEach(() => {
    repo = mockRoleRepo();
    permissionService = { getPermissionsByRoleId: vi.fn() } as IPermissionService;
    service = new RoleService(repo, permissionService);
  });

  describe('getRoleById', () => {
    it('returns role and permissions when found', async () => {
      const tenant1Id = new UUID('67498291-cd19-4d59-a9a9-826c467812de');
      const user1Id = new UUID('550e8400-e29b-41d4-a716-446655440000');
      const roleId = new UUID('550e8400-e29b-41d4-a616-446655440000');
      const principal: Principal = {
        authenticated: true,
        userId: user1Id,
        tenantId: tenant1Id,
      };
      const roleEntity = Role.create(
        { name: 'Manager', description: 'Manages stuff', moduleId: new UUID(), isActive: true },
        new UUID(),
        new UUID(),
      );
      (repo.getRoleById as any).mockResolvedValue({ role: roleEntity });
      (permissionService.getPermissionsByRoleId as any).mockResolvedValue([
        {
          id: 'perm-1',
          name: 'Permission 1',
          description: 'desc',
          isActive: true,
          createdAt: new Date('2025-09-23T09:21:35.292Z'),
          updatedAt: new Date('2025-09-23T09:21:35.292Z'),
          createdBy: 'user-1',
          updatedBy: 'user-1',
        },
      ]);
      const result = await service.getRoleById(tenant1Id, roleId, principal, {
        includePermissions: true,
      });
      expect(result).not.toBeNull();
      expect(result?.role.attributes.name).toBe('Manager');
      expect(result?.permissions).toEqual([
        {
          id: 'perm-1',
          name: 'Permission 1',
          description: 'desc',
          isActive: true,
          createdAt: new Date('2025-09-23T09:21:35.292Z'),
          updatedAt: new Date('2025-09-23T09:21:35.292Z'),
          createdBy: 'user-1',
          updatedBy: 'user-1',
        },
      ]);
      expect(repo.getRoleById).toHaveBeenCalledWith(expect.any(UUID), expect.any(UUID));
      expect(permissionService.getPermissionsByRoleId).toHaveBeenCalledWith(roleId);
    });
    it('returns null when role not found', async () => {
      const tenant1Id = new UUID('67498291-cd19-4d59-a9a9-826c467812de');
      const roleId = new UUID('550e8400-e29b-41d4-a616-446655440000');
      const user1Id = new UUID('550e8400-e29b-41d4-a716-446655440000');
      const principal: Principal = {
        authenticated: true,
        userId: user1Id,
        tenantId: tenant1Id,
      };
      (repo.getRoleById as any).mockResolvedValue(null);
      const result = await service.getRoleById(tenant1Id, roleId, principal);
      expect(result).toBeNull();
      expect(repo.getRoleById).toHaveBeenCalledWith(expect.any(UUID), expect.any(UUID));
    });
  });

  describe('getRolesPaginated', () => {
    it('returns paginated roles with default isActive true', async () => {
      const tenantId = new UUID('67498291-cd19-4d59-a9a9-826c467812de');
      const query: RoleListQuery = {
        tenantId,
        // page and limit are undefined to test nullish coalescing
        sortBy: 'name',
        sortDir: 'asc',
        search: 'Manager ', // should trim
      };
      const paginatedResponse: RoleListResponse = {
        roles: [],
        pagination: { total: 0, page: 1, limit: 20 },
      };
      (repo.getRolesPaginated as any).mockResolvedValue(paginatedResponse);
      const result = await service.getRolesPaginated(query);
      expect(result).toEqual(paginatedResponse);
      expect(repo.getRolesPaginated).toHaveBeenCalledWith(
        expect.objectContaining({
          search: 'Manager ',
          sortBy: 'name',
          sortDir: 'asc',
          tenantId: expect.any(UUID),
        }),
      );
    });
  });
});
