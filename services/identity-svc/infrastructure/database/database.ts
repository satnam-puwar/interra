import type { UsersTable } from './schemas/users-table';
import type { ModulesTable } from './schemas/modules-table';
import type { TenantsTable } from './schemas/tenants-table';
import type { TenantModulesTable } from './schemas/tenant-modules-table';
import type { GroupsTable } from './schemas/groups-table';
import type { RolesTable } from './schemas/roles-table';
import type { UserRolesTable } from './schemas/user-roles-table';
import type { PermissionsTable } from './schemas/permissions-table';
import type { RolePermissionsTable } from './schemas/role-permissions-table';

export interface IdentityDatabase {
  'identity.users': UsersTable;
  'identity.tenants': TenantsTable;
  'identity.modules': ModulesTable;
  'identity.tenant_modules': TenantModulesTable;
  'identity.groups': GroupsTable;
<<<<<<< HEAD
=======
  'identity.roles': RolesTable;
  'identity.user_roles': UserRolesTable;
  'identity.permissions': PermissionsTable;
  'identity.role_permissions': RolePermissionsTable;
>>>>>>> 0ee498ecab2a88675e480fb67c8262732b2376b8
}
