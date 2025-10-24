import type { Kysely, Selectable } from 'kysely';
import type { PermissionAttributes } from '@domain/interfaces/role-repo';
import type { IdentityDatabase } from '@infrastructure/database/database';
import type { IPermissionRepository } from '@domain/interfaces/permission-repo';
import { UUID } from '@intterra/shared-domain/value-objects';

export class PermissionRepository implements IPermissionRepository {
  private readonly _db: Kysely<IdentityDatabase>;
  constructor(db: Kysely<IdentityDatabase>) {
    this._db = db;
  }

  async getPermissionsByRoleId(roleId: UUID): Promise<PermissionAttributes[]> {
    const permissions = await this._db
      .selectFrom('identity.role_permissions')
      .innerJoin(
        'identity.permissions',
        'identity.role_permissions.permissionId',
        'identity.permissions.id',
      )
      .selectAll('identity.permissions')
      .where('identity.role_permissions.roleId', '=', roleId.attributes.value)
      .where('identity.role_permissions.isActive', '=', true)
      .where('identity.permissions.isActive', '=', true)
      .orderBy('identity.permissions.name', 'asc')
      .execute();
    return reConstructPermissions(permissions);
  }
}

function reConstructPermissions(
  permissions: Selectable<IdentityDatabase['identity.permissions']>[],
): PermissionAttributes[] {
  return permissions.map(p => ({
    id: new UUID(p.id),
    name: p.name,
    description: p.description,
    isActive: p.isActive,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    createdBy: new UUID(p.createdBy),
    updatedBy: new UUID(p.updatedBy),
  }));
}
