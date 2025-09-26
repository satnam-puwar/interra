import type { UUID } from '@intterra/shared-domain/value-objects';
import type { PermissionAttributes } from '@domain/interfaces/role-repo';

export interface IPermissionRepository {
  getPermissionsByRoleId(roleId: UUID): Promise<PermissionAttributes[]>;
}
