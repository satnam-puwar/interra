import type { Generated } from 'kysely';
import type { RelationshipTable } from './relationship-table';

export interface UserTenantMappingTable extends RelationshipTable {
  userId: string;
  tenantId: string
  is_primary_tenant: Generated<boolean>;
  secondary_tenant_id: string | null
  isActive: Generated<boolean>;
  expireAt: Date | null;
}