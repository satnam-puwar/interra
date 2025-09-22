import type { UsersTable } from './schemas/users-table';

export interface IncidentDatabase {
  'incident.users': UsersTable;
}
