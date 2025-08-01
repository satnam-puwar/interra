import type { Generated } from 'kysely';

export interface EntityTable {
  id: Generated<string>;
  createdAt: Generated<Date>;
  updatedAt: Generated<Date>;
}