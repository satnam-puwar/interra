import type { EntityTable } from './base-entity-table';
import type { Generated } from 'kysely';

export interface TenantsTable extends EntityTable {
  name: string;
  contactEmail: string;
  contactNumber: string | null;
  address: string | null;
  isActive: Generated<boolean>;
  isPublic: Generated<boolean>;
  externalAuthId: string | null;
}
