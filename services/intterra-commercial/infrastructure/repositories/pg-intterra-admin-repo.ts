import type { IntterraAdminRepository } from '@domain/interfaces';
import type { Kysely} from 'kysely';
import { sql } from 'kysely';
import type { IntterraCommercialDB } from '../database/database';
import type { IntterraAdminUserAttributes } from '@domain/entities';
import { IntterraAdminUser} from '@domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '../../../../lib/errors';
import type { AdminLevelEnum } from '../database/schemas/types';


export class PgIntterraAdminRepo implements IntterraAdminRepository {

  // Private property for the database client.
  private readonly _client: Kysely<IntterraCommercialDB>;

  // Constructor initializes the repository with a Kysely database client.
  constructor(client: Kysely<IntterraCommercialDB>) {
    this._client = client;
  }


  async add(userAttrs: Omit<IntterraAdminUserAttributes, 'active'>): Promise<IntterraAdminUser> {
    const newUser = await this._client
      .insertInto('intterra_admin') // Specifies the "users" table in the "public_users" schema.
      .values({
        fusionAuthUserId: userAttrs.fusionAuthUserId,
        email: userAttrs.email,
        firstName: userAttrs.firstName,
        lastName: userAttrs.lastName,
        adminLevel: sql.lit(userAttrs.adminLevel as AdminLevelEnum),
        active: true, // Set active to true as it's omitted from input
        createdBy: userAttrs.createdBy, // Include createdBy
        notes: userAttrs.notes, // Include notes
      })
      .returningAll() // Returns all columns of the inserted row.
      .executeTakeFirstOrThrow(); // Executes the query and throws an error if no row is returned.

    return PgIntterraAdminRepo.mapToEntity(newUser); // Maps the database row to a User entity.
  }


  async getByEmail(email: string): Promise<IntterraAdminUser | null> {
    const user = await this._client
      .selectFrom('intterra_admin') // Specifies the "intterra_admin" table.
      .where('email', '=', email.toLowerCase()) // Filters rows where the email matches (case-insensitive).
      .selectAll() // Selects all columns from the table.
      .executeTakeFirst(); // Executes the query and returns the first row, or null if no row is found.
    // Maps the database row to an IntterraAdminUser entity if found.
    return user ? PgIntterraAdminRepo.mapToEntity(user) : null;
  }


  async getByFusionAuthUserId(fusionAuthUserId: string): Promise<IntterraAdminUser | null> {
    const user = await this._client
      .selectFrom('intterra_admin') // Specifies the "users" table in the "public_users" schema.
      .where('fusionAuthUserId', '=', fusionAuthUserId) // Filters rows where the Cognito ID matches.
      .selectAll() // Selects all columns from the table.
      .executeTakeFirst(); // Executes the query and returns the first row, or null if no row is found.

    return user ? PgIntterraAdminRepo.mapToEntity(user) : null; // Maps the database row to a User entity if found.
  }


  async updateByFusionAuthUserId(fusionAuthUserId: string,
    userAttrs: Partial<IntterraAdminUserAttributes>): Promise<IntterraAdminUser> {
    const updatedUser = await this._client
      .updateTable('intterra_admin') // Specifies the "users" table in the "public_users" schema.
      .set({
        updatedAt: new Date(),
        ...(userAttrs.email !== undefined && { email: userAttrs.email }),
        ...(userAttrs.firstName !== undefined && { firstName: userAttrs.firstName }),
        ...(userAttrs.lastName !== undefined && { lastName: userAttrs.lastName }),
        ...(userAttrs.adminLevel !== undefined && { adminLevel: sql.lit(userAttrs.adminLevel as AdminLevelEnum) }),
        ...(userAttrs.active !== undefined && { active: userAttrs.active }),
        ...(userAttrs.createdBy !== undefined && { createdBy: userAttrs.createdBy }),
        ...(userAttrs.notes !== undefined && { notes: userAttrs.notes }),
      })
      .where('fusionAuthUserId', '=', fusionAuthUserId) // Filters rows where the Cognito ID matches.
      .returningAll() // Returns all columns of the updated row.
      .executeTakeFirstOrThrow()
      .catch((error: unknown) => {
        if (!(error instanceof Error)) throw new Error('Failed to update user for unknown reason');
        if (error.message === 'no result') throw new NotFoundError(`User with FusionAuth ID ${fusionAuthUserId} not found`);
        throw new Error(`Failed to update user`, { cause: error });
      });

    return PgIntterraAdminRepo.mapToEntity(updatedUser); // Maps the database row to a User entity.
  }

  // mapToEntity: Maps a database row to a User entity.
  // Accepts a database row and returns a User entity.
  private static mapToEntity(dbUser: any): IntterraAdminUser {
    return new IntterraAdminUser({
      adminId: dbUser.adminId, // Add adminId here
      fusionAuthUserId: dbUser.fusionAuthUserId,
      email: dbUser.email,
      firstName: dbUser.firstName,
      lastName: dbUser.lastName,
      adminLevel: dbUser.adminLevel,
      active: dbUser.active,
      createdBy: dbUser.createdBy, // No conditional spreading needed if it can be null
      notes: dbUser.notes, // No conditional spreading needed if it can be null
    }, new UUID(dbUser.adminId), dbUser.createdAt, dbUser.updatedAt); // Constructs an IntterraAdminUser entity.
  }
}