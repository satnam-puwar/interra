import type { EntityTable } from './entity-table';
import type { Generated } from 'kysely';


export interface TenantTable extends EntityTable {
  name: string;
  contactEmail: string | null;
  address: string | null;
  phoneNumber: string | null;
  defaultRegion: string | null;
  storageLocation: string | null;
  isActive: Generated<boolean>;
}