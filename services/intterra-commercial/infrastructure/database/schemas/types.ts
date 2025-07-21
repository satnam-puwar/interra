
// Enum types
export type AdminLevelEnum =
  | 'GLOBAL_ADMIN'
  | 'PLATFORM_MANAGER'
  | 'TENANT_SUPPORT'
  | 'MODULE_DEVELOPER'
  | 'BILLING_ADMIN';

export type StaffAccessLevelEnum =
  | 'FULL_ACCESS'
  | 'SUPPORT_ACCESS'
  | 'READ_ONLY_ACCESS'
  | 'BILLING_ACCESS'
  | 'MODULE_ACCESS';

export type UserTypeEnum =
  | 'TENANT_ADMIN'
  | 'TENANT_MANAGER'
  | 'USER_MANAGER'
  | 'DISPATCHER'
  | 'FIELD_USER'
  | 'ANALYST'
  | 'STANDARD_USER'
  | 'READ_ONLY_USER'
  | 'GUEST'
  | 'EXTERNAL_PARTNER';

export type RoleTypeEnum =
  | 'SYSTEM_DEFAULT'
  | 'MODULE_DEFAULT'
  | 'TENANT_CUSTOM';

export type PermissionCategoryEnum =
  | 'USER_MANAGEMENT'
  | 'ROLE_MANAGEMENT'
  | 'TENANT_CONFIG'
  | 'PLATFORM_ADMIN'
  | 'DATA_SHARING'
  | 'INCIDENT_MANAGEMENT'
  | 'GIS_MAPPING'
  | 'WORKSPACE_MANAGEMENT'
  | 'PAGE_MANAGEMENT';

export type PermissionScopeEnum =
  | 'GLOBAL'
  | 'TENANT'
  | 'WORKSPACE'
  | 'PAGE';

export type GroupTypeEnum =
  | 'INTERNAL'
  | 'CROSS_TENANT'
  | 'REGIONAL'
  | 'PROJECT_BASED'
  | 'TEMPORARY';

export type WorkspaceTypeEnum =
  | 'INCIDENT_RESPONSE'
  | 'DAILY_OPERATIONS'
  | 'TRAINING'
  | 'PROJECT_BASED'
  | 'MUTUAL_AID'
  | 'EMERGENCY_COORDINATION';

export type PageTypeEnum =
  | 'DASHBOARD'
  | 'COMMAND_CONTROL'
  | 'OPERATIONAL'
  | 'PUBLIC_INFO'
  | 'PLANNING'
  | 'ANALYSIS'
  | 'COMMUNICATION';

export type WorkspaceAccessTypeEnum =
  | 'OWNER'
  | 'INVITED_PARTICIPANT'
  | 'INTER_AGENCY_COORDINATOR'
  | 'TEMPORARY_ACCESS'
  | 'OBSERVER'
  | 'SUPPORT_STAFF';

export type PageAccessLevelEnum =
  | 'FULL_ACCESS'
  | 'EDIT_ACCESS'
  | 'VIEW_ONLY'
  | 'RESTRICTED_VIEW'
  | 'COORDINATOR_ACCESS';

export type InvitationTypeEnum =
  | 'REUSABLE'
  | 'SINGLE_USE'
  | 'TIME_LIMITED'
  | 'ROLE_SPECIFIC';

export type InvitationStatusEnum =
  | 'PENDING'
  | 'ACCEPTED'
  | 'EXPIRED'
  | 'REVOKED'
  | 'DECLINED';

export type WorkspaceInvitationTypeEnum =
  | 'INTERNAL_USER'
  | 'EXTERNAL_AGENCY'
  | 'TEMPORARY_USER'
  | 'MUTUAL_AID_REQUEST'
  | 'TRAINING_PARTICIPANT';

export type MfaTypeEnum =
  | 'TOTP'
  | 'SMS'
  | 'EMAIL'
  | 'HARDWARE_TOKEN'
  | 'BACKUP_CODES';

export type MembershipStatusEnum =
  | 'ACTIVE'
  | 'PENDING_APPROVAL'
  | 'SUSPENDED'
  | 'EXPIRED'
  | 'REVOKED';

export type GrantSourceEnum =
  | 'SYSTEM_DEFAULT'
  | 'MODULE_AUTO_ASSIGNMENT'
  | 'TENANT_CUSTOM'
  | 'MANUAL_ASSIGNMENT';

export type AssignmentContextEnum =
  | 'PRIMARY_TENANT'
  | 'CROSS_TENANT_COLLABORATION'
  | 'MUTUAL_AID'
  | 'TRAINING'
  | 'TEMPORARY_ASSIGNMENT'
  | 'INTTERRA_STAFF_ACCESS';