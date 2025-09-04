import type { UUID } from '@intterra/shared-domain/value-objects';
import type { EntityTable } from './entity-table';
import type { Generated, ColumnType } from 'kysely';

// UsersTable: Represents the schema for the "users" table in the database.
// Extends the base EntityTable schema to include user-specific fields.
export interface UsersTable extends EntityTable {
  password: string; // password associated with the user.
  email: string; // User's email address.
  firstName: string; // User's first name.
  lastName: string; // User's last name.
  isActive: Generated<boolean>; // Indicates whether the user's account is active, generated automatically.
  lastLoginAt: Date | null; // Timestamp of the user's last login, or null if never logged in.
  // Selectable type must match what the driver returns (string). Allow UUID|string on insert/update.
  created_by: ColumnType<string, UUID | string | undefined, UUID | string | undefined>; // UUID of the user who created this record.
  updated_by: ColumnType<string, UUID | string | undefined, UUID | string | undefined>; // UUID of the user who last updated this record.
}
