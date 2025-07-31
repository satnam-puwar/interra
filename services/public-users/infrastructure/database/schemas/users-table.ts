import type { EntityTable } from "./entity-table";
import type { Generated } from "kysely";

// UsersTable: Represents the schema for the "users" table in the database.
// Extends the base EntityTable schema to include user-specific fields.
export interface UsersTable extends EntityTable {
  cognitoId: string; // Cognito ID associated with the user.
  email: string; // User's email address.
  firstName: string; // User's first name.
  lastName: string; // User's last name.
  isActive: Generated<boolean>; // Indicates whether the user's account is active, generated automatically.
  lastLoginAt: Date | null; // Timestamp of the user's last login, or null if never logged in.
}