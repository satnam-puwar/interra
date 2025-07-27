import type { Generated } from 'kysely';
import type { RelationshipTable } from './relationship-table';

export interface UserRoleTenantMappingTable extends RelationshipTable {
  userId: string; // Foreign key to user
  roleId: string; // Foreign key to role
  tenantId: string | null; // Foreign key to tenant, null for global roles
  isActive: Generated<boolean>;
  expireAt: Date | null;
}