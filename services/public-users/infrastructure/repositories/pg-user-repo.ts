import type { IUserRepository } from '@domain/interfaces';
import type { Kysely } from 'kysely';
import type { PublicUsersDB } from '../database/database';
import { User } from '@domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';

// Helper function for reconstructing entities from database data (INFRASTRUCTURE LAYER)
function reconstructUser(userData: {
  id: string;
  password: string;
  firstName: string;
  lastName: string;
  email: string;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
}): User {
  return new User(
    {
      providerId: '', // Default value for now since it's not in the current schema
      password: userData.password,
      email: userData.email,
      firstName: userData.firstName,
      lastName: userData.lastName,
      isActive: userData.isActive,
      lastLoginAt: userData.lastLoginAt,
      picture: null, // Default value for now since it's not in the current schema
    },
    {
      id: new UUID(userData.id),
      createdAt: userData.createdAt,
      updatedAt: userData.updatedAt,
      createdBy: new UUID(userData.createdBy),
      updatedBy: new UUID(userData.updatedBy),
    },
  );
}

export class PgUserRepo implements IUserRepository {
  // Private property for the database client.
  private readonly _client: Kysely<PublicUsersDB>;

  // Constructor initializes the repository with a Kysely database client.
  constructor(client: Kysely<PublicUsersDB>) {
    this._client = client;
  }

  // save: Unified method that handles both insert and update operations for User entities
  async save(user: User): Promise<User> {
    // Check if user exists by looking for existing record
    const existingUser = await this._client
      .selectFrom('public_users.users')
      .where('id', '=', user.id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    if (existingUser) {
      // UPDATE existing user
      const updated = await this._client
        .updateTable('public_users.users')
        .set({
          password: user.attributes.password,
          firstName: user.attributes.firstName,
          lastName: user.attributes.lastName,
          email: user.attributes.email,
          isActive: user.attributes.isActive,
          lastLoginAt: user.attributes.lastLoginAt,
          updatedAt: new Date(),
          updatedBy: user.updatedBy.attributes.value,
        })
        .where('id', '=', user.id.attributes.value)
        .returningAll()
        .executeTakeFirstOrThrow()
        .catch((error: unknown) => {
          if (error instanceof Error && error.message.includes('no result')) {
            throw new NotFoundError(`User with ID ${user.id.attributes.value} not found`);
          }
          throw new Error('Failed to update user', { cause: error });
        });

      return reconstructUser(updated);
    } else {
      // INSERT new user
      const inserted = await this._client
        .insertInto('public_users.users')
        .values({
          id: user.id.attributes.value,
          password: user.attributes.password,
          firstName: user.attributes.firstName,
          lastName: user.attributes.lastName,
          email: user.attributes.email,
          isActive: user.attributes.isActive,
          lastLoginAt: user.attributes.lastLoginAt,
          createdBy: user.createdBy.attributes.value, // Kysely will map this to created_by
          updatedBy: user.updatedBy.attributes.value,
        })
        .returningAll()
        .executeTakeFirstOrThrow()
        .catch((error: unknown) => {
          if (!(error instanceof Error))
            throw new Error('Failed to create user for unknown reason');
          throw new Error(`Failed to create user: ${error.message}`, { cause: error });
        });

      return reconstructUser(inserted);
    }
  }

  // getByEmail: Retrieves a user from the database by their email address.
  async getByEmail(email: string): Promise<User | null> {
    const user = await this._client
      .selectFrom('public_users.users')
      .where('email', '=', email.toLowerCase())
      .selectAll()
      .executeTakeFirst();

    return user ? reconstructUser(user) : null;
  }

  // getById: Retrieves a user from the database by their UUID.
  async getById(id: UUID): Promise<User | null> {
    const user = await this._client
      .selectFrom('public_users.users')
      .where('id', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return user ? reconstructUser(user) : null;
  }

  // delete: Removes a user from the database by their UUID.
  async deleteById(id: UUID): Promise<void> {
    await this._client
      .deleteFrom('public_users.users')
      .where('id', '=', id.attributes.value)
      .execute();
  }
}
