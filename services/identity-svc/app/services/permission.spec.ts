import type { IPermissionRepository } from '@domain/interfaces/permission-repo';
import { UUID } from '@intterra/shared-domain/value-objects';
import { createMockPermissionRepository } from 'tests/fixtures';
import { beforeEach, describe, expect, it } from 'vitest';
import { PermissionService } from './permission';

describe('PermissionService', () => {
  let repo: IPermissionRepository;
  let service: PermissionService;

  beforeEach(() => {
    repo = createMockPermissionRepository();
    service = new PermissionService(repo);
  });

  it('returns permissions for role', async () => {
    const roleId = new UUID();
    const permissions = [
      {
        id: 'perm-1',
        name: 'Permission 1',
        description: 'desc',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: 'user-1',
        updatedBy: 'user-1',
      },
    ];
    (repo.getPermissionsByRoleId as any).mockResolvedValue(permissions);
    const result = await service.getPermissionsByRoleId(roleId);
    expect(result).toEqual(permissions);
    expect(repo.getPermissionsByRoleId).toHaveBeenCalledWith(roleId);
  });
});
