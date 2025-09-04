import type { IUserRepository } from '@domain/interfaces';
import type { Kysely, Selectable } from 'kysely';
import type { PublicUsersDB } from '../database/database';
import { User } from '@domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';

// Helper function for reconstructing entities from database data (INFRASTRUCTURE LAYER)
function reconstructUser(userData: Selectable<PublicUsersDB['public_users.users']>): User {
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
    },
  );
}

export class PgUserRepo implements IUserRepository {
  // Private property for the database client.
  private readonly _client: Kysely<PublicUsersDB>;
  // Cache whether audit columns (created_by/updated_by) are available in the DB.
  // null = unknown, true = available, false = not available
  private _auditColsAvailable: boolean | null = null;

  // Constructor initializes the repository with a Kysely database client.
  constructor(client: Kysely<PublicUsersDB>) {
    this._client = client;
  }

  private static isUndefinedColumnError(error: unknown): boolean {
    // Postgres undefined_column error code
    const err = error as { code?: string; message?: string } | undefined;
    return (
      !!err &&
      (err.code === '42703' ||
        (typeof err.message === 'string' &&
          (err.message.includes('column "created_by"') ||
            err.message.includes('column "updated_by"'))))
    );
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
      try {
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
            ...(this._auditColsAvailable !== false ? { updated_by: user.id.attributes.value } : {}),
          })
          .where('id', '=', user.id.attributes.value)
          .returningAll()
          .executeTakeFirstOrThrow();

        // If we reached here, audit columns are available (or not used)
        this._auditColsAvailable ??= true;
        return reconstructUser(updated);
      } catch (error: unknown) {
        // If the error is undefined column, retry without audit fields and cache result
        if (PgUserRepo.isUndefinedColumnError(error)) {
          this._auditColsAvailable = false;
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
            })
            .where('id', '=', user.id.attributes.value)
            .returningAll()
            .executeTakeFirstOrThrow();
          return reconstructUser(updated);
        }
        if (error instanceof Error && error.message.includes('no result')) {
          throw new NotFoundError(`User with ID ${user.id.attributes.value} not found`);
        }
        throw new Error('Failed to update user', { cause: error });
      }
    } else {
      // INSERT new user
      try {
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
            ...(this._auditColsAvailable !== false
              ? {
                  created_by: user.id.attributes.value,
                  updated_by: user.id.attributes.value,
                }
              : {}),
          })
          .returningAll()
          .executeTakeFirstOrThrow();

        this._auditColsAvailable ??= true;
        return reconstructUser(inserted);
      } catch (error: unknown) {
        if (PgUserRepo.isUndefinedColumnError(error)) {
          this._auditColsAvailable = false;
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
            })
            .returningAll()
            .executeTakeFirstOrThrow();
          return reconstructUser(inserted);
        }
        if (!(error instanceof Error)) throw new Error('Failed to create user for unknown reason');
        throw new Error(`Failed to create user: ${error.message}`, { cause: error });
      }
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
