import type { Kysely } from 'kysely';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import { User } from '@domain/entities/user';
import type { IdentityDatabase } from '../database/database';
import { UUID } from '@intterra/shared-domain/value-objects';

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
          updatedAt: new Date(),
        })
        .where('id', '=', user.id.attributes.value)
        .returningAll()
        .executeTakeFirstOrThrow();

      return reconstructUser(updated);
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
          updatedBy: user.createdBy.attributes.value,
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      return reconstructUser(inserted);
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
}
