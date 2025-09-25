import type { EntityTable } from './base-entity-table';

export interface ResourceCategoriesTable extends EntityTable {
  value: string;
  description: string | null;
}
