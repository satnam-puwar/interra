import type { BulkUserService } from '@app/services/bulk-user';
import type { WelcomeNotifier } from '@app/notifications/welcome-notifier';
import type { IPermissionService } from '@app/services/permission';
import type { PasswordValidationService } from '@app/services/password-validation.service';
import type {
  IDefaultPasswordPolicyService,
  IEntraRepository,
  IEntraService,
  IGroupRepository,
  IGroupService,
  IInvitationNotifier,
  IInvitationRepository,
  IInvitationService,
  ILoginPolicyService,
  IModuleService,
  INotificationRepo,
  INotificationService,
  IOauth2Repository,
  IOauth2Service,
  IPermissionRepository,
  IRoleService,
  IStaffService,
  IStaffTenantRepository,
  ITenantRepository,
  ITenantService,
  ITermsAndConditionsRepository,
  ITermsAndConditionsService,
  IUser2FaRepository,
  IUser2FaService,
  IUserMfaRepository,
  IUserMfaService,
  IUserRepository,
  IUserService,
} from '@domain/interfaces';
import type { IModuleRepo } from '@domain/interfaces/module-repo';
import type { IPasswordRepository } from '@domain/interfaces/password-repo';
import type { IPasswordPolicyService } from '@domain/interfaces/password-service';
import type { IRoleRepository } from '@domain/interfaces/role-repo';
import type { PgStaffTenantRepo } from '@infrastructure/repositories/pg-staff-tenant-repo';
import type { Principal } from '@intterra/authz';
import { type IAuthorizationManagementService, type IAuthorizationService } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import { type IdentityServiceDIContainer } from 'di';
import { type MockedObject, vi } from 'vitest';
import type { IMessagePublisher } from '@intterra/message-bus';

// ============================================================================
// Event Log
// ============================================================================

export function createMockEventLogPublisher(): MockedObject<IMessagePublisher> {
  return {
    publish: vi.fn().mockResolvedValue(undefined),
    publishBatch: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
  };
}

// ============================================================================
// Authorization
// ============================================================================

export function createMockAuthorizationService(): MockedObject<IAuthorizationService> {
  return {
    can: vi.fn().mockResolvedValue(true),
    enforceOrThrow: vi.fn().mockResolvedValue(undefined),
  };
}

export function createMockAuthorizationManagementService(): MockedObject<IAuthorizationManagementService> {
  return {
    addUserToGroup: vi.fn().mockResolvedValue(undefined),
    removeUserFromGroup: vi.fn().mockResolvedValue(undefined),
    createFineGrainedPolicy: vi.fn().mockResolvedValue(undefined),
    deleteFineGrainedPolicy: vi.fn().mockResolvedValue(undefined),
    createCoarseGrainedPolicy: vi.fn().mockResolvedValue(undefined),
    deleteCoarseGrainedPolicy: vi.fn().mockResolvedValue(undefined),
  };
}

export const user1Id = new UUID('550e8400-e29b-41d4-a716-446655440000');
export const tenant1Id = new UUID('67498291-cd19-4d59-a9a9-826c467812de');

export function createMockPrincipal(overrides: Partial<Principal> = {}): Principal {
  return {
    authenticated: true,
    userId: user1Id,
    tenantId: tenant1Id,
    ...overrides,
  };
}

// ============================================================================
// Repositories
// ============================================================================

export function createMockUserRepository(): MockedObject<IUserRepository> {
  return {
    save: vi.fn(),
    getById: vi.fn(),
    getByAuthId: vi.fn(),
    getByEmail: vi.fn(),
    getByUsername: vi.fn(),
    delete: vi.fn(),
    getUsers: vi.fn(),
    getUsersByIds: vi.fn(),
    savePasswordResetRequest: vi.fn(),
    assignGroupsToUser: vi.fn(),
    assignRolesToUser: vi.fn(),
  };
}

export function createMockGroupRepository(): MockedObject<IGroupRepository> {
  return {
    save: vi.fn(),
    getById: vi.fn(),
    getByName: vi.fn(),
    getByTenantId: vi.fn(),
    getGroupMembers: vi.fn(),
    getGroupByIdAndTenant: vi.fn(),
    validateUsersExistAndBelongToTenant: vi.fn(),
    addUsersToGroup: vi.fn(),
    isUserMemberOfGroup: vi.fn(),
    removeUserFromGroup: vi.fn(),
    getByNames: vi.fn(),
  };
}

export function createMockRoleRepository(): MockedObject<IRoleRepository> {
  return {
    getById: vi.fn(),
    getByName: vi.fn(),
    getRolesByNames: vi.fn(),
    getRoleById: vi.fn(),
    getRolesByIds: vi.fn(),
    getRolesByModules: vi.fn(),
    getRolesPaginated: vi.fn(),
  };
}

export function createMockTenantRepository(): MockedObject<ITenantRepository> {
  return {
    save: vi.fn(),
    getById: vi.fn(),
    getByName: vi.fn(),
    delete: vi.fn(),
    enableModuleForTenant: vi.fn(),
    getTenantModules: vi.fn(),
    setTenantModuleStatus: vi.fn(),
    searchTenantsWithModules: vi.fn(),
    getAllTenants: vi.fn(),
    getTenantsByUserId: vi.fn(),
  };
}

export function createMockOauth2Repository(): MockedObject<IOauth2Repository> {
  return {
    getAuthUrl: vi.fn(),
    exchangeCodeForTokens: vi.fn(),
    decodeIdToken: vi.fn(),
    createAuthExternalUser: vi.fn(),
    getLogoutUrl: vi.fn(),
    createExternalTenant: vi.fn(),
    deleteExternalTenant: vi.fn(),
    updateAuthExternalUserEmail: vi.fn(),
    deleteAuthExternalUser: vi.fn(),
    createAuthExternalStaff: vi.fn(),
    sendForgotPasswordUrl: vi.fn(),
    changeUserPassword: vi.fn(),
    sendAccountStatusEmail: vi.fn(),
    sendMagicLoginEmail: vi.fn(),
    updateExternalTenantPasswordPolicy: vi.fn(),
    getUserActions: vi.fn(),
    unlockAccount: vi.fn(),
    createUserAction: vi.fn(),
    updateFailedAuthConfig: vi.fn(),
  };
}

export function createMockEntraRepository(): MockedObject<IEntraRepository> {
  return {
    checkUserByEmail: vi.fn(),
  };
}

export function createMockStaffTenantRepository(): MockedObject<IStaffTenantRepository> {
  return {
    save: vi.fn(),
    getAllTenantsAndUpdateStaffTenantTable: vi.fn(),
    saveUserWithTenants: vi.fn(),
  };
}

export function createMockTermsAndConditionsRepository(): MockedObject<ITermsAndConditionsRepository> {
  return {
    save: vi.fn(),
    getByTenantId: vi.fn(),
    getById: vi.fn(),
  };
}

export function createMockUser2FaRepository(): MockedObject<IUser2FaRepository> {
  return {
    sendEmailCode: vi.fn(),
    generateTotpSecret: vi.fn(),
    activate2Fa: vi.fn(),
    deactivate2Fa: vi.fn(),
  };
}

export function createMockInvitationRepository(): MockedObject<IInvitationRepository> {
  return {
    createInvitation: vi.fn(),
    getInvitationByToken: vi.fn(),
    getInvitationById: vi.fn(),
    revokeInvitation: vi.fn(),
    updateLastUsed: vi.fn(),
    getGuestInvitationByToken: vi.fn(),
    getGuestInvitationById: vi.fn(),
    getGuestInvitations: vi.fn(),
    getActiveGuestInvitationsByEmail: vi.fn(),
    getUserInvitations: vi.fn(),
    revokeInvitations: vi.fn(),
    deleteInvitations: vi.fn(),
    extendInvitationExpiration: vi.fn(),
    markGuestInvitationAsAccepted: vi.fn(),
    verifyGuestTokenAndGetDetails: vi.fn(),
    getInvitationWithUsages: vi.fn(),
    revokeGuestInvitation: vi.fn(),
    saveMany: vi.fn(),
    deleteGuestInvitations: vi.fn(),
    getGuestInvitationsById: vi.fn(),
    getUserInvitationByToken: vi.fn(),
    getAllInvitationsForTenant: vi.fn(),
    getAllGuestInvitationsForTenant: vi.fn(),
    useInvitation: vi.fn(),
    markEmailTokenVerified: vi.fn(),
    getGuestInvitationByEmailToken: vi.fn(),
  };
}

export function createMockNotificationRepository(): MockedObject<INotificationRepo> {
  return {
    getUserNotificationCategoryPrefs: vi.fn(),
    saveUserNotificationCategoryPrefs: vi.fn(),
    getUserNotificationGlobalPrefs: vi.fn(),
    saveUserNotificationGlobalPrefs: vi.fn(),
  };
}

export function createMockPasswordPolicyRepository(): MockedObject<IPasswordRepository> {
  return {
    save: vi.fn(),
    getByTenantId: vi.fn(),
    delete: vi.fn(),
  };
}

export function createMockPermissionRepository(): MockedObject<IPermissionRepository> {
  return {
    getPermissionsByRoleId: vi.fn(),
  };
}

export function createMockModuleRepository(): MockedObject<IModuleRepo> {
  return {
    getAllModules: vi.fn(),
    getModuleById: vi.fn(),
  };
}

// ============================================================================
// Services
// ============================================================================

export function createMockUserService(): MockedObject<IUserService> {
  return {
    createUser: vi.fn(),
    updateUser: vi.fn(),
    getUsers: vi.fn(),
    getUserById: vi.fn(),
    deleteUser: vi.fn(),
    getUserByEmail: vi.fn(),
    setUserStatus: vi.fn(),
    extendAccountExpiry: vi.fn(),
    adminInitiatePasswordReset: vi.fn(),
  };
}

export function createMockGroupService(): MockedObject<IGroupService> {
  return {
    createGroup: vi.fn(),
    updateGroup: vi.fn(),
    getGroupById: vi.fn(),
    getGroupsByTenantId: vi.fn(),
    deleteGroup: vi.fn(),
    getGroupMembers: vi.fn(),
    addUsersToGroup: vi.fn(),
    removeUserFromGroup: vi.fn(),
  };
}

export function createMockRoleService(): MockedObject<IRoleService> {
  return {
    getRoleById: vi.fn(),
    getRolesPaginated: vi.fn(),
  };
}

export function createMockTenantService(): MockedObject<ITenantService> {
  return {
    createTenant: vi.fn(),
    getTenantById: vi.fn(),
    updateTenant: vi.fn(),
    setTenantStatus: vi.fn(),
    setTenantPublicStatus: vi.fn(),
    setTenantModuleStatus: vi.fn(),
    getTenantModules: vi.fn(),
    searchTenantsWithModules: vi.fn(),
    getTenantsByUserId: vi.fn(),
  };
}

export function createMockModuleService(): MockedObject<IModuleService> {
  return {
    getAllModules: vi.fn(),
    getModuleById: vi.fn(),
  };
}

export function createMockStaffService(): MockedObject<IStaffService> {
  return {
    createStaff: vi.fn(),
    assignTenantsToStaff: vi.fn(),
  };
}

export function createMockUser2FaService(): MockedObject<IUser2FaService> {
  return {
    send2FaCode: vi.fn(),
    activate2Fa: vi.fn(),
    deactivate2Fa: vi.fn(),
  };
}

export function createMockUserMfaService(): MockedObject<IUserMfaService> {
  return {
    addMfa: vi.fn(),
    getMfaByUserId: vi.fn(),
  };
}

export function createMockUserMfaRepository(): MockedObject<IUserMfaRepository> {
  return {
    save: vi.fn(),
    getByUserId: vi.fn(),
  };
}

export function createMockInvitationService(): MockedObject<IInvitationService> {
  return {
    createInvitationLink: vi.fn(),
    createGuestInvitations: vi.fn(),
    getGuestInvitations: vi.fn(),
    getUserInvitations: vi.fn(),
    revokeInvitations: vi.fn(),
    deleteInvitations: vi.fn(),
    extendInvitationExpiration: vi.fn(),
    getInvitationById: vi.fn(),
    getGuestInvitationById: vi.fn(),
    getGuestInvitationByToken: vi.fn(),
    acceptGuestInvitation: vi.fn(),
    revokeGuestInvitation: vi.fn(),
    extendGuestInvitationExpiry: vi.fn(),
    deleteGuestInvitations: vi.fn(),
    acceptInvitation: vi.fn(),
    exportGuestInvitations: vi.fn(),
    exportInvitations: vi.fn(),
    consumeGuestInvitationToken: vi.fn(),
  };
}

export function createMockTermsAndConditionsService(): MockedObject<ITermsAndConditionsService> {
  return {
    upsertTerms: vi.fn(),
    getLatestTerms: vi.fn(),
    enableTerms: vi.fn(),
    disableTerms: vi.fn(),
  };
}

export function createMockEntraService(): MockedObject<IEntraService> {
  return {
    checkUserExists: vi.fn(),
  };
}

export function createMockOauth2Service(): MockedObject<IOauth2Service> {
  return {
    externalAuthUrl: vi.fn(),
    handleCallback: vi.fn(),
    getLogoutUrl: vi.fn(),
    externalAuthUserCreate: vi.fn(),
    sendForgotPasswordLink: vi.fn(),
  };
}

export function createMockNotificationService(): MockedObject<INotificationService> {
  return {
    getNotificationPreferences: vi.fn(),
    updateNotificationPreferences: vi.fn(),
  };
}

export function createMockPasswordPolicyService(): MockedObject<IPasswordPolicyService> {
  return {
    updatePasswordPolicy: vi.fn(),
    getPasswordPoliciesByTenantId: vi.fn(),
  };
}

export function createMockPermissionService(): MockedObject<IPermissionService> {
  return {
    getPermissionsByRoleId: vi.fn(),
  };
}

export function createMockDefaultPasswordPolicyService(): MockedObject<IDefaultPasswordPolicyService> {
  return {
    getDefaultPasswordPolicy: vi.fn(),
    updateDefaultPasswordPolicy: vi.fn(),
  };
}

export function createMockPasswordValidationService(): MockedObject<PasswordValidationService> {
  return {
    validatePassword: vi.fn(),
    validatePasswordOrThrow: vi.fn(),
  } as unknown as MockedObject<PasswordValidationService>;
}

export function createMockLoginPolicyService(): MockedObject<ILoginPolicyService> {
  return {
    getLoginPolicy: vi.fn(),
    setLoginPolicy: vi.fn(),
    updateLoginPolicy: vi.fn(),
  };
}

export function createMockInvitationNotifier(): MockedObject<IInvitationNotifier> {
  return {
    sendGuestInvitation: vi.fn().mockResolvedValue(undefined),
    sendGuestUserEmailVerification: vi.fn().mockResolvedValue(undefined),
  };
}

export function createMockBulkUserService(): MockedObject<BulkUserService> {
  return {
    validateBulkUsers: vi.fn(),
  } as unknown as MockedObject<BulkUserService>;
}

export function createMockWelcomeNotifier(): MockedObject<WelcomeNotifier> {
  return {
    sendWelcomeEmails: vi.fn(),
  } as unknown as MockedObject<WelcomeNotifier>;
}

export function createMockDiContainer(overrides: Partial<IdentityServiceDIContainer> = {}): IdentityServiceDIContainer {
  return {
    externalUserService: createMockOauth2Service(),
    externalAuthRepo: createMockOauth2Repository(),
    entraUserService: createMockEntraService(),
    entraAuthRepo: createMockEntraRepository(),
    tenantService: createMockTenantService(),
    userService: createMockUserService(),
    groupService: createMockGroupService(),
    roleService: createMockRoleService(),
    authorizationService: createMockAuthorizationService(),
    authorizationManagementService: createMockAuthorizationManagementService(),
    moduleService: createMockModuleService(),
    userMfaService: createMockUserMfaService(),
    user2FaService: createMockUser2FaService(),
    staffService: createMockStaffService(),
    passwordPolicy: createMockPasswordPolicyService(),
    loginPolicyService: createMockLoginPolicyService(),
    termsAndConditionsService: createMockTermsAndConditionsService(),
    invitationService: createMockInvitationService(),
    notificationService: createMockNotificationService(),
    staffTenantRepo: createMockStaffTenantRepository() as unknown as PgStaffTenantRepo,
    eventLogPublisher: createMockEventLogPublisher(),
    defaultPasswordPolicy: createMockDefaultPasswordPolicyService(),
    passwordValidationService: createMockPasswordValidationService(),
    bulkUserService: createMockBulkUserService(),
    welcomeNotifier: createMockWelcomeNotifier(),
    ...overrides,
  };
}
