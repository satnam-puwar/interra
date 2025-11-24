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
import type { PasswordPoliciesTable } from './schemas/password-policies-table';
import type { DefaultPasswordPolicyTable } from './schemas/default-password-policy-table';
import type {
  TermsAndConditionsTable,
  TermsAndConditionsTranslationsTable,
} from './schemas/terms-and-conditions-table';
import type { TenantTncSettingsTable } from './schemas/tenant-tnc-settings-table';
import type { InvitationsTable } from './schemas/invitations-table';
import type { InvitationRolesTable } from './schemas/invitation-roles-table';
import type { InvitationLinkGroupsTable } from './schemas/invitation-groups-table';
import type { InvitationUsagesTable } from './schemas/invitation-usage-table';
import type { NotificationCategory } from './schemas/notification-category';
import type { UserResolvedNotificationPrefs } from './schemas/user-resolved-notification-prefs';
import type { UserNotificationGlobalPrefs } from './schemas/user-notification-global-prefs';
import type { NotificationPrefAudits } from './schemas/notification-pref-audits';
import type { UserNotificationCategoryPrefs } from './schemas/user-notification-category-prefs';
import type { GuestInvitationsTable } from './schemas/guest-invitations-table';
import type { GuestInvitationEventsTable } from './schemas/guest-invitation-events-table';
import type { GuestInvitationRolesTable } from './schemas/guest-invitation-roles-table';
import type { GuestInvitationGroupsTable } from './schemas/guest-invitation-groups-table';
import type { StaffTenantsTable } from './schemas/staff-tenants-table';
import type { PasswordResetRequestsTable } from './schemas/password-reset-requests-table';
import type { TenantLoginPolicyTable } from './schemas/tenant-login-policy-table';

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
  'identity.password_policies': PasswordPoliciesTable;
  'identity.default_password_policy': DefaultPasswordPolicyTable;
  'identity.terms_and_conditions': TermsAndConditionsTable;
  'identity.terms_and_conditions_translations': TermsAndConditionsTranslationsTable;
  'identity.tenant_tnc_settings': TenantTncSettingsTable;
  'identity.invitations': InvitationsTable;
  'identity.invitation_roles': InvitationRolesTable;
  'identity.invitation_groups': InvitationLinkGroupsTable;
  'identity.invitation_usages': InvitationUsagesTable;
  'identity.notification_categories': NotificationCategory;
  'identity.user_resolved_notification_prefs': UserResolvedNotificationPrefs;
  'identity.user_notification_global_prefs': UserNotificationGlobalPrefs;
  'identity.notification_pref_audits': NotificationPrefAudits;
  'identity.user_notification_category_prefs': UserNotificationCategoryPrefs;
  'identity.guest_invitations': GuestInvitationsTable;
  'identity.guest_invitation_events': GuestInvitationEventsTable;
  'identity.guest_invitation_roles': GuestInvitationRolesTable;
  'identity.guest_invitation_groups': GuestInvitationGroupsTable;
  'identity.staff_tenants': StaffTenantsTable;
  'identity.password_reset_requests': PasswordResetRequestsTable;
  'identity.tenant_login_policy': TenantLoginPolicyTable;
}
