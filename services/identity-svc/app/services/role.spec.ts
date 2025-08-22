import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import { RoleService } from './role';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Role } from '@domain/entities/role';

function mockRoleRepo(): IRoleRepository {
  return {
    getById: vi.fn(),
    getByName: vi.fn(),
    getRolesByNames: vi.fn(),
    getRolesByTenant: vi.fn(),
  } as unknown as IRoleRepository;
}

describe('RoleService', () => {
  let repo: IRoleRepository;
  let service: RoleService;

  beforeEach(() => {
    repo = mockRoleRepo();
    service = new RoleService(repo);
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
});
