import type { Generated } from 'kysely';

export interface RelationshipTable {
  id: Generated<string>;
  createdAt: Generated<Date>;
  updatedAt: Generated<Date>;
  createdBy: string | null;
}