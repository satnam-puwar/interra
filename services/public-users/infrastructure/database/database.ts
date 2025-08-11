import type { UsersTable } from './schemas/users-table';

import type { MigrationsTable } from './schemas/migrations-table';
import type { PoliciesTable } from './schemas/policies-table';
import type { OtpsTable } from './schemas/otps-table';
import type { LocationTable } from './schemas/location-table';

export interface PublicUsersDB {
  'public_users.users': UsersTable;
  'public_users.otps': OtpsTable; // Add the otps table
  'public_users.policies': PoliciesTable;
  'public_users.location': LocationTable;
  'migrations': MigrationsTable;
}

// This tells Kysely about all tables in our database