import type { UserTable } from './schemas/user-table';
import type { ModuleTable } from './schemas/module-table';
import type { TenantTable } from './schemas/tenant-table';
import type { TenantModuleMappingTable } from './schemas/tenant-module-mapping-table';
import type { RoleTable } from './schemas/role-table';
import type { UserRoleTenantMappingTable } from './schemas/user-role-tenant-mapping-table';
import type { UserTenantMappingTable } from './schemas/user-tenant-mapping-table';

export interface IntterraCommercialDB {
  'identity.users': UserTable;
  'identity.tenants': TenantTable;
  'identity.modules': ModuleTable;
  'identity.roles': RoleTable;
  'identity.user_role_tenant_mapping': UserRoleTenantMappingTable;
  'identity.tenant_module_mapping': TenantModuleMappingTable;
  'identity.user_tenant_mapping': UserTenantMappingTable
}
