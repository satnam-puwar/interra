import type { UsersTable } from './schemas/users-table';
import type { ModulesTable } from './schemas/modules-table';
import type { TenantsTable } from './schemas/tenants-table';
import type { TenantModuleMappingTable } from './schemas/tenant-module-mapping-table';
import type { RoleTable } from './schemas/role-table';
import type { UserRoleTenantMappingTable } from './schemas/user-role-tenant-mapping-table';
import type { UserTenantMappingTable } from './schemas/user-tenant-mapping-table';

export interface IntterraCommercialDB {
  'identity.users': UsersTable;
  'identity.tenants': TenantsTable;
  'identity.modules': ModulesTable;
  'identity.roles': RoleTable;
  'identity.user_role_tenant_mapping': UserRoleTenantMappingTable;
  'identity.tenant_module_mapping': TenantModuleMappingTable;
  'identity.user_tenant_mapping': UserTenantMappingTable
}
