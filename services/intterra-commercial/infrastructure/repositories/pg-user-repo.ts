// infrastructure/repositories/pg-user-repo.ts

import type { Kysely } from 'kysely';
import type { AddUserRequest, IUserRepository } from '@domain/interfaces/user-repo';
import type { UserAttributes } from '@domain/entities/user';
import { User } from '@domain/entities/user';
import type { IntterraCommercialDB } from '../database/database';
import { NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';

export class PgUserRepo implements IUserRepository {
  private readonly _client: Kysely<IntterraCommercialDB>;

  constructor(client: Kysely<IntterraCommercialDB>) {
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
        mfaName: attrs.mfaName,
        mfaEnabled: attrs.mfaEnabled ?? false,
        isSystemApplicationUser: attrs.isSystemApplicationUser ?? false,
        isActive: attrs.isActive ?? true,
        createdBy: attrs.createdBy.attributes.value
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return new User(
      {
        authId: new UUID(insertedUser.authId),
        tenantId: new UUID(insertedUser.tenantId),
        firstName: insertedUser.firstName,
        middleName: insertedUser.middleName,
        lastName: insertedUser.lastName,
        email: insertedUser.email,
        username: insertedUser.username,
        mfaName: insertedUser.mfaName,
        mfaEnabled: insertedUser.mfaEnabled,
        isSystemApplicationUser: insertedUser.isSystemApplicationUser,
        isActive: insertedUser.isActive,
      },
      {
        id: new UUID(insertedUser.id),
        createdAt: insertedUser.createdAt,
        updatedAt: insertedUser.updatedAt,
        createdBy: new UUID(insertedUser.createdBy)
      }
    );
  }

  async getById(id: UUID): Promise<User | null> {
    const user = await this._client
      .selectFrom('identity.users')
      .where('id', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return user ? new User(
      {
        authId: new UUID(user.authId),
        tenantId: new UUID(user.tenantId),
        firstName: user.firstName,
        middleName: user.middleName,
        lastName: user.lastName,
        email: user.email,
        username: user.username,
        mfaName: user.mfaName,
        mfaEnabled: user.mfaEnabled,
        isSystemApplicationUser: user.isSystemApplicationUser,
        isActive: user.isActive,
      },
      {
        id: new UUID(user.id),
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        createdBy: new UUID(user.createdBy)
      }
    ) : null;
  }

  async getByAuthId(id: UUID): Promise<User | null> {

    const user = await this._client
      .selectFrom('identity.users')
      .where('authId', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return user ? new User(
      {
        authId: new UUID(user.authId),
        tenantId: new UUID(user.tenantId),
        firstName: user.firstName,
        middleName: user.middleName,
        lastName: user.lastName,
        email: user.email,
        username: user.username,
        mfaName: user.mfaName,
        mfaEnabled: user.mfaEnabled,
        isSystemApplicationUser: user.isSystemApplicationUser,
        isActive: user.isActive,
      },
      {
        id: new UUID(user.id),
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        createdBy: new UUID(user.createdBy)
      }
    ) : null;
  }

  async getByEmail(email: string): Promise<User | null> {
    const user = await this._client
      .selectFrom('identity.users')
      .where('email', '=', email)
      .selectAll()
      .executeTakeFirst();

    return user ? new User(
      {
        authId: new UUID(user.authId),
        tenantId: new UUID(user.tenantId),
        firstName: user.firstName,
        middleName: user.middleName,
        lastName: user.lastName,
        email: user.email,
        username: user.username,
        mfaName: user.mfaName,
        mfaEnabled: user.mfaEnabled,
        isSystemApplicationUser: user.isSystemApplicationUser,
        isActive: user.isActive,
      },
      {
        id: new UUID(user.id),
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        createdBy: new UUID(user.createdBy)
      }
    ) : null;
  }

  async getByUsername(username: string): Promise<User | null> {
    const user = await this._client
      .selectFrom('identity.users')
      .where('username', '=', username)
      .selectAll()
      .executeTakeFirst();

    return user ? new User(
      {
        authId: new UUID(user.authId),
        tenantId: new UUID(user.tenantId),
        firstName: user.firstName,
        middleName: user.middleName,
        lastName: user.lastName,
        email: user.email,
        username: user.username,
        mfaName: user.mfaName,
        mfaEnabled: user.mfaEnabled,
        isSystemApplicationUser: user.isSystemApplicationUser,
        isActive: user.isActive,
      },
      {
        id: new UUID(user.id),
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        createdBy: new UUID(user.createdBy)
      }
    ) : null;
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

    return new User(
      {
        authId: new UUID(updated.authId),
        tenantId: new UUID(updated.tenantId),
        firstName: updated.firstName,
        middleName: updated.middleName,
        lastName: updated.lastName,
        email: updated.email,
        username: updated.username,
        mfaName: updated.mfaName,
        mfaEnabled: updated.mfaEnabled,
        isSystemApplicationUser: updated.isSystemApplicationUser,
        isActive: updated.isActive,
      },
      {
        id: new UUID(updated.id),
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
        createdBy: new UUID(updated.createdBy)
      }
    );
  }
}
