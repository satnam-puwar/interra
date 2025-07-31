// infrastructure/repositories/pg-user-repo.ts

import type { Kysely } from 'kysely';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { UserAttributes } from '@domain/entities/user';
import { User } from '@domain/entities/user';
import type { IntterraCommercialDB } from '../database/database';
import { CommonError, NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';

export class PgUserRepo implements IUserRepository {
  private readonly _client: Kysely<IntterraCommercialDB>;

  constructor(client: Kysely<IntterraCommercialDB>) {
    this._client = client;
  }

  async add(attrs: UserAttributes): Promise<User> {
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
        mfaName: attrs.mfaName,
        mfaEnabled: attrs.mfaEnabled ?? false,
        isSystemApplicationUser: attrs.isSystemApplicationUser ?? false,
        isActive: attrs.isActive ?? true,
        createdBy: attrs.createdBy
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return PgUserRepo.mapToEntity(insertedUser);
  }

  async getById(id: UUID): Promise<User | null> {
    const user = await this._client
      .selectFrom('identity.users')
      .where('id', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return user ? PgUserRepo.mapToEntity(user) : null;
  }

  async getByAuthId(id: UUID): Promise<User | null> {

    const user = await this._client
      .selectFrom('identity.users')
      .where('authId', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return user ? PgUserRepo.mapToEntity(user) : null;
  }

  async getByEmail(email: string): Promise<User | null> {
    const user = await this._client
      .selectFrom('identity.users')
      .where('email', '=', email)
      .selectAll()
      .executeTakeFirst();

    return user ? PgUserRepo.mapToEntity(user) : null;
  }

  async getByUsername(username: string): Promise<User | null> {
    const user = await this._client
      .selectFrom('identity.users')
      .where('username', '=', username)
      .selectAll()
      .executeTakeFirst();

    return user ? PgUserRepo.mapToEntity(user) : null;
  }

  async update(id: UUID, updates: Partial<UserAttributes>): Promise<User> {
    const updated = await this._client
      .updateTable('identity.users')
      .set({
        ...updates,
        tenantId: updates.tenantId?.attributes.value,
        authId: updates.authId?.attributes.value,
      })
      .where('id', '=', id.attributes.value)
      .returningAll()
      .executeTakeFirstOrThrow()
      .catch((error: unknown) => {
        if (!(error instanceof Error)) throw new Error('Failed to update user for unknown reason');
        if (error.message === 'no result') throw new NotFoundError(`User with ID ${id.attributes.value} not found`);
        throw new Error(`Failed to update user`, { cause: error });
      });

    return PgUserRepo.mapToEntity(updated);
  }

  async assignRole(
    userId: UUID,
    tenantId: UUID,
    roleId: UUID,
    createdBy: string
  ): Promise<void> {

    await this._client
      .insertInto('identity.user_role_tenant_mapping') // assumes CamelCasePlugin is used
      .values({
        userId: userId.attributes.value,
        roleId: roleId.attributes.value,
        tenantId: tenantId.attributes.value,
        createdBy: createdBy,
        expireAt: null, // explicitly setting it, or omit if your DB default is null
      })
      .execute();
  }

  // TODO: you shouldn't be able to create a user without assigning a tenant
  async userTenantAssign(
    userId: UUID,
    tenantId: UUID,
    createdBy: string
  ): Promise<void> {
    if (userId.attributes.value === null || userId.attributes.value === undefined || userId.attributes.value.trim() === '') {
      throw new CommonError(` User ID is required to assign a tenant`, 400);
    }
    await this._client
      .insertInto('identity.user_tenant_mapping') // assumes CamelCasePlugin is used
      .values({
        userId: userId.attributes.value,
        tenantId: tenantId.attributes.value,
        is_primary_tenant: true,
        secondary_tenant_id: null,
        createdBy: createdBy
      })
      .execute();
  }

  private static mapToEntity(row: any): User {
    return new User(
      {
        authId: row.authId,
        tenantId: new UUID(row.tenantId),
        firstName: row.firstName,
        middleName: row.middleName,
        lastName: row.lastName,
        email: row.email,
        username: row.username,
        mfaName: row.mfaName,
        mfaEnabled: row.mfaEnabled,
        isSystemApplicationUser: row.isSystemApplicationUser,
        isActive: row.isActive,
        createdBy: row.createdBy,
      },
      new UUID(row.id),
      row.createdAt,
      row.updatedAt,
    );
  }
}
