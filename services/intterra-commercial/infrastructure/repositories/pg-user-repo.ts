// infrastructure/repositories/pg-user-repo.ts

import type { Kysely } from 'kysely';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import { User } from '@domain/entities/user';
import type { IntterraCommercialDB } from '../database/database';
import { CommonError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import { getUUIDValue } from '@intterra/shared-domain/value-objects';

export class PgUserRepo implements IUserRepository {
  private readonly _client: Kysely<IntterraCommercialDB>;

  constructor(client: Kysely<IntterraCommercialDB>) {
    this._client = client;
  }

  async add(attrs: User['attributes']): Promise<User> {
    const insertedUser = await this._client
      .insertInto('user')
      .values({
        authId: attrs.authId,
        firstName: attrs.firstName,
        middleName: attrs.middleName,
        lastName: attrs.lastName,
        email: attrs.email,
        username: attrs.username,
        mfaName: attrs.mfaName,
        mfaEnable: attrs.mfaEnable ?? false,
        isSystemApplicationUser: attrs.isSystemApplicationUser ?? false,
        isActive: attrs.isActive ?? true,
        createdBy: attrs.createdBy
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return PgUserRepo.mapToEntity(insertedUser);
  }

  async getById(id: string): Promise<User | null> {
    const user = await this._client
      .selectFrom('user')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst();

    return user ? PgUserRepo.mapToEntity(user) : null;
  }

  async getByAuthId(id: string): Promise<User | null> {

    const user = await this._client
      .selectFrom('user')
      .selectAll()
      .where('authId', '=', id)
      .executeTakeFirst();



    return user ? PgUserRepo.mapToEntity(user) : null;
  }

  async getByEmail(email: string): Promise<User | null> {
    const user = await this._client
      .selectFrom('user')
      .selectAll()
      .where('email', '=', email)
      .executeTakeFirst();

    return user ? PgUserRepo.mapToEntity(user) : null;
  }

  async getByUserName(username: string): Promise<User | null> {
    const user = await this._client
      .selectFrom('user')
      .selectAll()
      .where('username', '=', username)
      .executeTakeFirst();

    return user ? PgUserRepo.mapToEntity(user) : null;
  }

  async updateById(id: string, updates: Partial<User['attributes']>): Promise<User> {
    const updated = await this._client
      .updateTable('user')
      .set({
        ...updates,
        updatedAt: new Date(),
      })
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirst()
      .catch((err: unknown) => {
        if (err instanceof Error && err.message.includes('no result')) {
          throw new CommonError(` Not found`, 404);
        }
        throw err;
      });

    if (!updated) {
      throw new CommonError(` Not found`, 404);
    }

    return PgUserRepo.mapToEntity(updated);
  }

  async userRoleAssign(
    userId: UUID,
    tenantId: UUID,
    roleId: string,
    createdBy: string
  ): Promise<void> {
    if (userId.attributes.value === null || userId.attributes.value === undefined || userId.attributes.value.trim() === '') {
      throw new CommonError(` User ID is required to assign a role`, 400);
    }

    const userUUID = getUUIDValue(userId);
    const tenantUUID = getUUIDValue(tenantId);


    await this._client
      .insertInto('user_role_tenant_mapping') // assumes CamelCasePlugin is used
      .values({
        userId: userUUID,
        roleId,
        tenantId: tenantUUID,
        createdBy,
        expireAt: null, // explicitly setting it, or omit if your DB default is null
      })
      .execute();
  }

  async userTenantAssign(
    userId: UUID,
    tenantId: UUID,
    createdBy: string
  ): Promise<void> {
    if (userId.attributes.value === null || userId.attributes.value === undefined || userId.attributes.value.trim() === '') {
      throw new CommonError(` User ID is required to assign a tenant`, 400);
    }



    const userUUID = getUUIDValue(userId);
    const tenantUUID = getUUIDValue(tenantId);


    await this._client
      .insertInto('user_tenant_mapping') // assumes CamelCasePlugin is used
      .values({
        userId: userUUID,
        tenantId: tenantUUID,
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
        firstName: row.firstName,
        middleName: row.middleName,
        lastName: row.lastName,
        email: row.email,
        username: row.username,
        mfaName: row.mfaName,
        mfaEnable: row.mfaEnable,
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
