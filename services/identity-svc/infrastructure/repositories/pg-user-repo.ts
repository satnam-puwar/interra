import type { Kysely } from 'kysely';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import { User } from '@domain/entities/user';
import type { IdentityDatabase } from '../database/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import { Role } from '@domain/entities';

// Helper function for reconstructing entities (INFRASTRUCTURE LAYER)
function reconstructUser(userData: {
  id: string;
  authId: string;
  tenantId: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  email: string;
  username: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
}): User {
  return new User(
    {
      authId: new UUID(userData.authId),
      tenantId: new UUID(userData.tenantId),
      firstName: userData.firstName,
      middleName: userData.middleName,
      lastName: userData.lastName,
      email: userData.email,
      username: userData.username,
      isActive: userData.isActive,
    },
    {
      id: new UUID(userData.id),
      createdAt: userData.createdAt,
      updatedAt: userData.updatedAt,
      createdBy: new UUID(userData.createdBy),
      updatedBy: new UUID(userData.updatedBy),
    }
  );
}

export class PgUserRepo implements IUserRepository {
  private readonly _client: Kysely<IdentityDatabase>;

  constructor(client: Kysely<IdentityDatabase>) {
    this._client = client;
  }

  // Unified save method (handles both insert and update)
  async save(user: User): Promise<User> {
    // Check if user exists by checking if it has a database-generated timestamp
    const existingUser = await this._client
      .selectFrom('identity.users')
      .where('id', '=', user.id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    if (existingUser) {
      // UPDATE existing user
      const updated = await this._client
        .updateTable('identity.users')
        .set({
          firstName: user.attributes.firstName,
          middleName: user.attributes.middleName,
          lastName: user.attributes.lastName,
          email: user.attributes.email,
          username: user.attributes.username,
          isActive: user.attributes.isActive,
          updatedBy: user.updatedBy.attributes.value,
          updatedAt: new Date(),
        })
        .where('id', '=', user.id.attributes.value)
        .returningAll()
        .executeTakeFirstOrThrow();

      await this.saveUserRoles(user);

      return this.reconstructUserData(updated);
    } else {
      // INSERT new user
      const inserted = await this._client
        .insertInto('identity.users')
        .values({
          id: user.id.attributes.value,
          authId: user.attributes.authId.attributes.value,
          tenantId: user.attributes.tenantId.attributes.value,
          firstName: user.attributes.firstName,
          middleName: user.attributes.middleName,
          lastName: user.attributes.lastName,
          email: user.attributes.email,
          username: user.attributes.username,
          isActive: user.attributes.isActive,
          createdBy: user.createdBy.attributes.value,
          updatedBy: user.updatedBy.attributes.value,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      await this.saveUserRoles(user);

      return this.reconstructUserData(inserted);
    }
  }

  private async saveUserRoles(user: User): Promise<void> {
    const userId = user.id.attributes.value;

    // Get current roles from database
    const existingRoles = await this._client
      .selectFrom('identity.user_roles')
      .select(['roleId'])
      .where('userId', '=', userId)
      .where('isActive', '=', true)
      .execute();

    const existingRoleIds = existingRoles.map(r => r.roleId);
    const newRoleIds = user.roles.map(r => r.id.attributes.value);

    // Remove roles that are no longer assigned
    const rolesToRemove = existingRoleIds.filter(roleId => !newRoleIds.includes(roleId));
    if (rolesToRemove.length > 0) {
      await this._client
        .updateTable('identity.user_roles')
        .set({ isActive: false, updatedAt: new Date() })
        .where('userId', '=', userId)
        .where('roleId', 'in', rolesToRemove)
        .execute();
    }

    // Add new roles
    const rolesToAdd = newRoleIds.filter(roleId => !existingRoleIds.includes(roleId));
    if (rolesToAdd.length > 0) {
      const userRoleValues = rolesToAdd.map(roleId => ({
        userId: userId,
        roleId: roleId,
        isActive: true,
        createdBy: user.createdBy.attributes.value,
        updatedBy: user.updatedBy.attributes.value,
      }));

      await this._client
        .insertInto('identity.user_roles')
        .values(userRoleValues)
        .onConflict((oc) =>
          oc.columns(['userId', 'roleId']).doUpdateSet({
            isActive: true,
            updatedAt: new Date()
          })
        )
        .execute();
    }
  }

  async getById(id: UUID): Promise<User | null> {
    const user = await this._client
      .selectFrom('identity.users')
      .where('id', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return user ? reconstructUser(user) : null;
  }

  async getByAuthId(id: UUID): Promise<User | null> {
    const user = await this._client
      .selectFrom('identity.users')
      .where('authId', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return user ? reconstructUser(user) : null;
  }

  async getByEmail(email: string): Promise<User | null> {
    const user = await this._client
      .selectFrom('identity.users')
      .where('email', '=', email)
      .selectAll()
      .executeTakeFirst();

    return user ? reconstructUser(user) : null;
  }

  async getByUsername(username: string): Promise<User | null> {
    const user = await this._client
      .selectFrom('identity.users')
      .where('username', '=', username)
      .selectAll()
      .executeTakeFirst();

    return user ? reconstructUser(user) : null;
  }

  async delete(id: UUID): Promise<void> {
    await this._client
      .deleteFrom('identity.users')
      .where('id', '=', id.attributes.value)
      .execute();
  }

  async addAgencyAdmin(userId: UUID, tenantId: UUID, createdBy: UUID): Promise<void> {

    const roleList = await this._client
      .selectFrom('identity.roles')
      .innerJoin('identity.tenant_modules', 'identity.roles.moduleId', 'identity.tenant_modules.moduleId')
      .select([
        'identity.roles.id as id',
        'identity.roles.name as name',
        'identity.roles.description as description',
      ])
      .where('identity.tenant_modules.tenantId', '=', tenantId.attributes.value)
      .where('identity.roles.isActive', '=', true)
      .where('identity.tenant_modules.isActive', '=', true)
      .where('identity.roles.name', 'in', ['User Admin', 'Tenant Admin', 'Role Admin'])
      .execute();

    if (roleList.length === 0) {
      throw new NotFoundError(`No active roles found for the tenant`);
    }

    const userRoleValues = roleList.map(role => ({
      userId: userId.attributes.value,
      roleId: role.id,
      isActive: true,
      createdBy: createdBy.attributes.value,
      updatedBy: createdBy.attributes.value,
    }));

    try {
      await this._client
        .insertInto('identity.user_roles')
        .values(userRoleValues)
        .execute();
    } catch (error) {
      throw new Error('Failed to insert user roles', { cause: error });
    }
  }

  private async reconstructUserData(userData: any): Promise<User> {
    const userRoles = await this._client
      .selectFrom('identity.user_roles')
      .innerJoin('identity.roles', 'identity.user_roles.roleId', 'identity.roles.id')
      .select([
        'identity.roles.id',
        'identity.roles.name',
        'identity.roles.description',
        'identity.roles.moduleId',
        'identity.roles.createdAt',
        'identity.roles.updatedAt',
        'identity.roles.createdBy',
        'identity.roles.updatedBy'
      ])
      .where('identity.user_roles.userId', '=', userData.id)
      .where('identity.user_roles.isActive', '=', true)
      .execute();

    const roles = userRoles.map(role => new Role({
      name: role.name,
      description: role.description,
      moduleId: new UUID(role.moduleId ?? ''),
      isActive: true
    }, {
      id: new UUID(role.id),
      createdAt: userData.createdAt,
      updatedAt: userData.updatedAt,
      createdBy: new UUID(userData.createdBy),
      updatedBy: new UUID(userData.updatedBy),
    }));

    const user = new User({
      authId: new UUID(userData.authId),
      tenantId: new UUID(userData.tenantId),
      firstName: userData.firstName,
      middleName: userData.middleName,
      lastName: userData.lastName,
      email: userData.email,
      username: userData.username,
      isActive: userData.isActive,
    }, {
      id: new UUID(userData.id),
      createdAt: userData.createdAt,
      updatedAt: userData.updatedAt,
      createdBy: new UUID(userData.createdBy),
      updatedBy: new UUID(userData.updatedBy),
    });

    user.setRoles(roles);

    return user;
  }

}
