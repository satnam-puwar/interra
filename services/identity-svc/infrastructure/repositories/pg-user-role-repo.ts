import type { Kysely } from 'kysely';
import type { IUserRoleRepository } from '@domain/interfaces/user-role-repo';
import { Role } from '@domain/entities/role';
import type { IdentityDatabase } from '../database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

export class PgUserRoleRepo implements IUserRoleRepository {
  private readonly _client: Kysely<IdentityDatabase>;

  constructor(client: Kysely<IdentityDatabase>) {
    this._client = client;
  }

  async saveUserRoles(userId: UUID, roles: Role[], createdBy: UUID): Promise<void> {
    if (roles.length === 0) return;

    const userRoleValues = roles.map(role => ({
      userId: userId.attributes.value,
      roleId: role.id.attributes.value,
      isActive: true,
      createdBy: createdBy.attributes.value,
      updatedBy: createdBy.attributes.value,
    }));

    await this._client
      .insertInto('identity.user_roles')
      .values(userRoleValues)
      .onConflict((oc) =>
        oc.columns(['userId', 'roleId']).doUpdateSet({
          isActive: true,
          updatedAt: new Date(),
          updatedBy: createdBy.attributes.value
        })
      )
      .execute();
  }

  async getUserRoles(userId: UUID): Promise<Role[]> {
    const userRoles = await this._client
      .selectFrom('identity.user_roles')
      .innerJoin('identity.roles', 'identity.user_roles.roleId', 'identity.roles.id')
      .select([
        'identity.roles.id',
        'identity.roles.name',
        'identity.roles.description',
        'identity.roles.moduleId',
        'identity.roles.isActive',
        'identity.roles.createdAt',
        'identity.roles.updatedAt',
        'identity.roles.createdBy',
        'identity.roles.updatedBy',
      ])
      .where('identity.user_roles.userId', '=', userId.attributes.value)
      .where('identity.user_roles.isActive', '=', true)
      .where('identity.roles.isActive', '=', true)
      .execute();

    return userRoles.map(role => new Role({
      name: role.name,
      description: role.description,
      moduleId: new UUID(role.moduleId ?? ''),
      isActive: role.isActive,
    }, {
      id: new UUID(role.id),
      createdAt: role.createdAt,
      updatedAt: role.updatedAt,
      createdBy: new UUID(role.createdBy),
      updatedBy: new UUID(role.updatedBy),
    }));
  }

  async removeUserRoles(userId: UUID, roleIds: UUID[], updatedBy: UUID): Promise<void> {
    if (roleIds.length === 0) return;

    await this._client
      .updateTable('identity.user_roles')
      .set({ isActive: false, updatedAt: new Date(), updatedBy: updatedBy.attributes.value })
      .where('userId', '=', userId.attributes.value)
      .where('roleId', 'in', roleIds.map(id => id.attributes.value))
      .execute();
  }

}