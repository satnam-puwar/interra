import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import { RoleService } from './role';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Role } from '@domain/entities/role';
import type { Principal } from '@intterra/authz';

function mockRoleRepo(): IRoleRepository {
  return {
    getRoleById: vi.fn(),
    getByName: vi.fn(),
    getRolesByNames: vi.fn(),
    getRolesByTenant: vi.fn(),
  } as unknown as IRoleRepository;
}

describe('RoleService', () => {
  let repo: IRoleRepository;
  let service: RoleService;
  let permissionService: { getPermissionsByRoleId: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    repo = mockRoleRepo();
    permissionService = {
      getPermissionsByRoleId: vi.fn().mockResolvedValue([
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
      ]),
    };
    service = new RoleService(repo, permissionService as any);
  });

  it('returns roles for tenant', async () => {
    const tenantId = new UUID().attributes.value;
    const roleEntity = Role.create(
      { name: 'User Admin', description: 'desc', moduleId: new UUID(), isActive: true },
      new UUID(),
      new UUID(),
    );
    (repo.getRolesByTenant as any).mockResolvedValue([roleEntity]);

    const result = await service.getRolesByTenantId(tenantId);
    expect(result).toHaveLength(1);
    expect(result[0].attributes.name).toBe('User Admin');
  });

  it('returns empty list when no roles', async () => {
    const tenantId = new UUID().attributes.value;
    (repo.getRolesByTenant as any).mockResolvedValue([]);
    const result = await service.getRolesByTenantId(tenantId);
    expect(result).toEqual([]);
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
});
