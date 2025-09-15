import type { UsersTable } from './schemas/users-table';
import type { ModulesTable } from './schemas/modules-table';
import type { TenantsTable } from './schemas/tenants-table';
import type { TenantModulesTable } from './schemas/tenant-modules-table';
import type { GroupsTable } from './schemas/groups-table';
import type { RolesTable } from './schemas/roles-table';
import type { UserRolesTable } from './schemas/user-roles-table';
import type { PermissionsTable } from './schemas/permissions-table';
import type { RolePermissionsTable } from './schemas/role-permissions-table';
import type { UsersGroupsTable } from './schemas/users-groups-table';
import type { GroupRolesTable } from './schemas/group-roles-table';
import type { TermsAndConditionsTable } from './schemas/terms-and-conditions-table';
import type { TenantTncSettingsTable } from './schemas/tenant-tnc-settings-table';
import type { UserMfaTable } from './schemas/user-mfa-table';
import type { InvitationsTable } from './schemas/invitations-table';
import type { InvitationRolesTable } from './schemas/invitation-roles-table';
import type { InvitationLinkGroupsTable } from './schemas/invitation-groups-table';
import type { InvitationUsagesTable } from './schemas/invitation-usage-table';

export interface IdentityDatabase {
  'identity.users': UsersTable;
  'identity.tenants': TenantsTable;
  'identity.modules': ModulesTable;
  'identity.tenant_modules': TenantModulesTable;
  'identity.groups': GroupsTable;
  'identity.roles': RolesTable;
  'identity.user_roles': UserRolesTable;
  'identity.permissions': PermissionsTable;
  'identity.role_permissions': RolePermissionsTable;
  'identity.users_groups': UsersGroupsTable;
  'identity.group_roles': GroupRolesTable;
  'identity.terms_and_conditions': TermsAndConditionsTable;
  'identity.tenant_tnc_settings': TenantTncSettingsTable;
  'identity.user_mfa': UserMfaTable;
  'identity.invitations': InvitationsTable;
  'identity.invitation_roles': InvitationRolesTable;
  'identity.invitation_groups': InvitationLinkGroupsTable;
  'identity.invitation_usages': InvitationUsagesTable;
}
