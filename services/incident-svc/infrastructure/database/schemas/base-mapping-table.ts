import type { Generated } from 'kysely';

export interface MappingTable {
  createdAt: Generated<Date>;
  updatedAt: Generated<Date>;
  createdBy: string;
  updatedBy: string;
  deletedAt: Date | null;
}
