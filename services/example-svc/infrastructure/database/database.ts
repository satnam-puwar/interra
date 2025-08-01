import type { UsersTable } from './schemas/users-table';

export interface CoreDB {
  'core.users': UsersTable;
}