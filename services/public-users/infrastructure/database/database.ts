import type { UsersTable } from './schemas/users-table';
import type { MigrationsTable } from './schemas/migrations-table';

export interface PublicUsersDB {
  'public_users.users': UsersTable;
  'migrations': MigrationsTable;
}

// This tells Kysely about all tables in our database