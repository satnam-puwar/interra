import type { UserRepository } from '@domain/interfaces';
import type { Kysely } from 'kysely';
import type { PublicUsersDB } from '../database/database';
import type { UserAttributes } from '@domain/entities';
import { User } from '@domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '../../../../lib/errors';


export class PgUserRepo implements UserRepository {

  // Private property for the database client.
  private readonly _client: Kysely<PublicUsersDB>;

  // Constructor initializes the repository with a Kysely database client.
  constructor(client: Kysely<PublicUsersDB>) {
    this._client = client;
  }

  // add: Inserts a new user into the database.
  // Accepts user attributes excluding the 'isActive' property.
  // Returns the created User entity.
  async add(userAttrs: Omit<UserAttributes, 'isActive'>): Promise<User> {
    const newUser = await this._client
      .insertInto('public_users.users') // Specifies the "users" table in the "public_users" schema.
      .values({
        cognitoId: userAttrs.cognitoId, // Cognito ID of the user.
        email: userAttrs.email, // Email address of the user.
        firstName: userAttrs.firstName, // First name of the user.
        lastName: userAttrs.lastName, // Last name of the user.
        lastLoginAt: userAttrs.lastLoginAt, // Last login timestamp of the user.
      })
      .returningAll() // Returns all columns of the inserted row.
      .executeTakeFirstOrThrow(); // Executes the query and throws an error if no row is returned.

    return PgUserRepo.mapToEntity(newUser); // Maps the database row to a User entity.
  }

  // getByEmail: Retrieves a user from the database by their email address.
  // Returns the User entity if found, or null if no user exists with the given email.
  async getByEmail(email: string): Promise<User | null> {
    const user = await this._client
      .selectFrom('public_users.users') // Specifies the "users" table in the "public_users" schema.
      .where('email', '=', email.toLowerCase()) // Filters rows where the email matches (case-insensitive).
      .selectAll() // Selects all columns from the table.
      .executeTakeFirst(); // Executes the query and returns the first row, or null if no row is found.

    return user ? PgUserRepo.mapToEntity(user) : null; // Maps the database row to a User entity if found.
  }

  // getByCognitoId: Retrieves a user from the database by their Cognito ID.
  // Returns the User entity if found, or null if no user exists with the given Cognito ID.
  async getByCognitoId(cognitoId: string): Promise<User | null> {
    const user = await this._client
      .selectFrom('public_users.users') // Specifies the "users" table in the "public_users" schema.
      .where('cognitoId', '=', cognitoId) // Filters rows where the Cognito ID matches.
      .selectAll() // Selects all columns from the table.
      .executeTakeFirst(); // Executes the query and returns the first row, or null if no row is found.

    return user ? PgUserRepo.mapToEntity(user) : null; // Maps the database row to a User entity if found.
  }

  // updateByCognitoId: Updates a user's attributes in the database using their Cognito ID.
  // Accepts partial user attributes for updating specific fields.
  // Returns the updated User entity.
  async updateByCognitoId(cognitoId: string, userAttrs: Partial<UserAttributes>): Promise<User> {
    const updatedUser = await this._client
      .updateTable('public_users.users') // Specifies the "users" table in the "public_users" schema.
      .set({
        ...userAttrs, // Updates the specified attributes.
        updatedAt: new Date(), // Sets the updated timestamp to the current date.
      })
      .where('cognitoId', '=', cognitoId) // Filters rows where the Cognito ID matches.
      .returningAll() // Returns all columns of the updated row.
      .executeTakeFirstOrThrow() // Executes the query and throws an error if no row is returned.
      .catch((error: unknown) => {
        if (!(error instanceof Error)) throw new Error('Failed to update user for unknown reason');
        if (error.message === 'no result') throw new NotFoundError(`User with Cognito ID ${cognitoId} not found`);
        throw new Error(`Failed to update user`, { cause: error });
      });

    return PgUserRepo.mapToEntity(updatedUser); // Maps the database row to a User entity.
  }

  // mapToEntity: Maps a database row to a User entity.
  // Accepts a database row and returns a User entity.
  private static mapToEntity(dbUser: any): User {
    return new User({
      cognitoId: dbUser.cognitoId, // Cognito ID of the user.
      email: dbUser.email, // Email address of the user.
      firstName: dbUser.firstName, // First name of the user.
      lastName: dbUser.lastName, // Last name of the user.
      isActive: dbUser.isActive, // Active status of the user.
      lastLoginAt: dbUser.lastLoginAt, // Last login timestamp of the user.
    }, {
      id: new UUID(dbUser.id),
      createdAt: dbUser.createdAt,
      updatedAt: dbUser.updatedAt,
      createdBy: new UUID(dbUser.createdBy),
    }); // Constructs a User entity with additional metadata.
  }
}