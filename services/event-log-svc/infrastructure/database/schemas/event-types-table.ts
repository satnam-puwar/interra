import type { Generated } from 'kysely';
import type { EntityTable } from './base-entity-table';

export interface EventTypesTable extends EntityTable {
  tenantId: string;
  service: string;
  eventType: string;
  description: string;
  schemaVersion: Generated<string>;
  jsonSchema: Record<string, unknown> | null;
  isActive: Generated<boolean>;
}
