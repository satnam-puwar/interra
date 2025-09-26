import type { Kysely } from 'kysely';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { PermissionAttributes } from '@domain/interfaces/role-repo';
import type { IdentityDatabase } from '@infrastructure/database/database';
import type { IPermissionRepository } from '@domain/interfaces/permission-repo';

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
      .select([
        'identity.permissions.id',
        'identity.permissions.name',
        'identity.permissions.description',
        'identity.permissions.isActive',
        'identity.permissions.createdAt',
        'identity.permissions.updatedAt',
        'identity.permissions.createdBy',
        'identity.permissions.updatedBy',
      ])
      .where('identity.role_permissions.roleId', '=', roleId.attributes.value)
      .where('identity.role_permissions.isActive', '=', true)
      .where('identity.permissions.isActive', '=', true)
      .orderBy('identity.permissions.name', 'asc')
      .execute();
    return permissions as PermissionAttributes[];
  }
}
