import type { EntityTable } from './entity-table';
import type { Generated } from 'kysely';


export interface TenantTable extends EntityTable {
  name: string;
  contactEmail: string | null;
  contactNumber: string | null;
  address: string | null;
  isActive: Generated<boolean>;
}