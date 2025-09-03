import type { EntityTable } from './entity-table';

export interface PoliciesTable extends EntityTable {
  type: string;
  version: number;
  language: string;
  title: string;
  content: string;
  lastUpdatedAt: string;
}
