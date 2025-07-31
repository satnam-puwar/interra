import type { Generated } from 'kysely';

export interface EntityTable {
  id: Generated<string>;
  createdAt: Generated<Date>;
  // TODO: add updateBy
  updatedAt: Generated<Date>;
  createdBy: string | null;
}