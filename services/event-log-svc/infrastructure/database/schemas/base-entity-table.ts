import type { Generated } from 'kysely';

export interface EntityTable {
  id: Generated<string>;
  createdAt: Generated<Date>;
  createdBy: string;
  updatedAt: Generated<Date>;
  updatedBy: string;
  isDeleted: Generated<boolean>;
}
