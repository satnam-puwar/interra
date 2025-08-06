import type { Kysely } from 'kysely';
import type { AddUserRequest, IUserRepository } from '@domain/interfaces/user-repo';
import type { UserAttributes } from '@domain/entities/user';
import { User } from '@domain/entities/user';
import type { IdentityDatabase } from '../database/database';
import { NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';

function constructUser(userData: {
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

  async add(attrs: AddUserRequest): Promise<User> {
    const insertedUser = await this._client
      .insertInto('identity.users')
      .values({
        authId: attrs.authId.attributes.value,
        tenantId: attrs.tenantId.attributes.value,
        firstName: attrs.firstName,
        middleName: attrs.middleName,
        lastName: attrs.lastName,
        email: attrs.email,
        username: attrs.username,
        isActive: attrs.isActive ?? true,
        createdBy: attrs.createdBy.attributes.value,
        updatedBy: attrs.createdBy.attributes.value,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return constructUser(insertedUser);
  }

  async getById(id: UUID): Promise<User | null> {
    const user = await this._client
      .selectFrom('identity.users')
      .where('id', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return user ? constructUser(user) : null;
  }

  async getByAuthId(id: UUID): Promise<User | null> {

    const user = await this._client
      .selectFrom('identity.users')
      .where('authId', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return user ? constructUser(user) : null;
  }

  async getByEmail(email: string): Promise<User | null> {
    const user = await this._client
      .selectFrom('identity.users')
      .where('email', '=', email)
      .selectAll()
      .executeTakeFirst();

    return user ? constructUser(user) : null;
  }

  async getByUsername(username: string): Promise<User | null> {
    const user = await this._client
      .selectFrom('identity.users')
      .where('username', '=', username)
      .selectAll()
      .executeTakeFirst();

    return user ? constructUser(user) : null;
  }

  async update(id: UUID, updates: Partial<UserAttributes>): Promise<User> {
    const { tenantId, authId, ...rest } = updates;

    const updated = await this._client
      .updateTable('identity.users')
      .set({
        ...rest,
        ...(tenantId ? { tenantId: tenantId.attributes.value } : {}),
        ...(authId ? { authId: authId.attributes.value } : {}),
      })
      .where('id', '=', id.attributes.value)
      .returningAll()
      .executeTakeFirstOrThrow()
      .catch((error: unknown) => {
        if (!(error instanceof Error)) throw new Error('Failed to update user for unknown reason');
        if (error.message === 'no result') throw new NotFoundError(`User with ID ${id.attributes.value} not found`);
        throw new Error(`Failed to update user`, { cause: error });
      });

    return constructUser(updated);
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
    console.log(roleList);

    if (roleList.length === 0 || roleList?.length === undefined) {
      throw new NotFoundError(`No active roles found for the tenant`);
    }

    const inserted = roleList.map(role => {
      this._client
        .insertInto('identity.user_roles')
        .values({
          userId: userId.attributes.value,
          roleId: role.id,
          isActive: true,
          createdBy: createdBy.attributes.value,
          updatedBy: createdBy.attributes.value,
        }).execute();
    });
    try {
      await Promise.all(inserted);
    } catch (error) {
      throw new Error('Failed to insert user roles', { cause: error });
    }
  }

}
