import type { MappingTable } from './base-mapping-table';
import type { Generated } from 'kysely';

// Mapping table assigning additional tenants to a staff user (beyond their primary tenantId on users)
export interface StaffTenantsTable extends MappingTable {
  userId: string;
  tenantId: string; // additional tenant the staff user is associated with
  isActive: Generated<boolean>;
}
