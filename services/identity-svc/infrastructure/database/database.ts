import type { UsersTable } from './schemas/users-table';
import type { ModulesTable } from './schemas/modules-table';
import type { TenantsTable } from './schemas/tenants-table';
import type { TenantModulesTable } from './schemas/tenant-modules-table';
import type { GroupsTable } from './schemas/groups-table';

export interface IdentityDatabase {
  'identity.users': UsersTable;
  'identity.tenants': TenantsTable;
  'identity.modules': ModulesTable;
  'identity.tenant_modules': TenantModulesTable;
  'itentity.groups': GroupsTable;
}
