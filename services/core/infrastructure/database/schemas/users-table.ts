import type { EntityTable } from './entity-table';

export interface UsersTable extends EntityTable {
  email: string;
}