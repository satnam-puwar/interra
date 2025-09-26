import type { UUID } from '@intterra/shared-domain/value-objects';
import type { PermissionAttributes } from '@domain/interfaces/role-repo';
import type { IPermissionRepository } from '@domain/interfaces/permission-repo';

export interface IPermissionService {
  getPermissionsByRoleId(roleId: UUID): Promise<PermissionAttributes[]>;
}

export class PermissionService implements IPermissionService {
  private readonly _permissionRepo: IPermissionRepository;
  constructor(permissionRepo: IPermissionRepository) {
    this._permissionRepo = permissionRepo;
  }

  async getPermissionsByRoleId(roleId: UUID): Promise<PermissionAttributes[]> {
    return this._permissionRepo.getPermissionsByRoleId(roleId);
  }
}
