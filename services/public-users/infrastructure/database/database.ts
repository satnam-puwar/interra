import type { UsersTable } from './schemas/users-table';

import type { MigrationsTable } from './schemas/migrations-table';
import type { PoliciesTable } from './schemas/policies-table';

export interface PublicUsersDB {
  'public_users.users': UsersTable;
  'public_users.policies': PoliciesTable;
  'migrations': MigrationsTable;
}

// This tells Kysely about all tables in our database