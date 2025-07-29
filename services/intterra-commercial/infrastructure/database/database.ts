import type { UserTable } from './schemas/user-table';
import type { SessionManagementTable } from './schemas/session-management';
import type { ModuleTable } from './schemas/module-table';
import type { PermissionsTable } from './schemas/permissions-table';
import type { TenantTable } from './schemas/tenant-table';
import type { TenantModuleMappingTable } from './schemas/tenant-module-mapping-table';
import type { RoleTable } from './schemas/role-table';
import type { GroupsTable } from './schemas/groups-table';
import type { UserGroupMappingTable } from './schemas/user-group-mapping-table';
import type { UserRoleTenantMappingTable } from './schemas/user-role-tenant-mapping-table';
import type { GroupsRoleMappingTable } from './schemas/groups-role-mapping-table';
import type { RolePermissionMappingTable } from './schemas/role-permission-mapping-table';
import type { PolicyTable } from './schemas/policy-table';
import type { UserTenantMappingTable } from './schemas/user-tenant-mapping-table';

export interface IntterraCommercialDB {
  'user': UserTable;
  'tenant': TenantTable;
  'module': ModuleTable;
  'permissions': PermissionsTable;
  'role': RoleTable;
  'groups': GroupsTable;
  'policy': PolicyTable;
  'user_group_mapping': UserGroupMappingTable;
  'user_role_tenant_mapping': UserRoleTenantMappingTable;
  'groups_role_mapping': GroupsRoleMappingTable;
  'role_permission_mapping': RolePermissionMappingTable;
  'tenant_module_mapping': TenantModuleMappingTable;
  'session_management': SessionManagementTable;
  'user_tenant_mapping': UserTenantMappingTable
}
