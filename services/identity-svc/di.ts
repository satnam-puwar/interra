/* v8 ignore start */
// Import necessary types and services
import { ExternalAuthUserService } from '@app/services/oauth2';
import type {
  IDefaultPasswordPolicyService,
  IGroupService,
  IModuleService,
  INotificationService,
  IOauth2Repository,
  IOauth2Service,
  IPasswordPolicyService,
  IRoleService,
  IStaffService,
  ITenantService,
  ITermsAndConditionsService,
  IUser2FaService,
  IUserMfaService,
  IUserService,
  IBulkUserService,
} from '@domain/interfaces';
import type { IInvitationService } from '@domain/interfaces/invitation-service';
import type { ILoginPolicyService } from '@domain/interfaces/login-policy-service';
import type { ILoginPolicyRepo } from '@domain/interfaces/login-policy-repo';
import { ExternalAuthRepository } from '@infrastructure/oauth2/oauth2-repo';
import { PgTenantRepo } from '@infrastructure/repositories/pg-tenant-repo';

import { InvitationNotifier } from '@app/notifications/invitation-notifier';
import {
  GroupService,
  ModuleService,
  PasswordPolicyService,
  RoleService,
  TenantService,
  UserMfaService,
  UserService,
} from '@app/services';
import { BulkUserService } from '@app/services/bulk-user';
import { DefaultPasswordPolicyService } from '@app/services/default-password-policy.service';
import { EntraUserService } from '@app/services/entra';
import { InvitationService } from '@app/services/invitation';
import { NotificationService } from '@app/services/notifications';
import { PermissionService } from '@app/services/permission';
import { StaffService } from '@app/services/staff';
import { TermsAndConditionsService } from '@app/services/terms-and-conditions';
import { User2FaService } from '@app/services/user-2fa.service';
import { PasswordValidationService } from '@app/services/password-validation.service';
import { LoginPolicyService } from '@app/services/login-policy.service';
import type { IEntraRepository, IEntraService } from '@domain/interfaces';
import type { IdentityDatabase } from '@infrastructure/database/database';
import { NodemailerEmailService } from '@infrastructure/email/nodemailer-email';
import { EntraRepository } from '@infrastructure/oauth2/entra-repo';
import { PgGroupRepo, PgModuleRepo, PgPasswordRepo, PgUserRepo } from '@infrastructure/repositories';
import { PgDefaultPasswordRepo } from '@infrastructure/repositories/default-password-policy.repo.pg';
import { PgLoginPolicyRepo } from '@infrastructure/repositories/pg-login-policy.repo';
import { PermissionRepository } from '@infrastructure/repositories/permission-repo';
import { PgInvitationRepo } from '@infrastructure/repositories/pg-invitation-repo';
import { PgNotificationRepo } from '@infrastructure/repositories/pg-notification-repo';
import { PgRoleRepo } from '@infrastructure/repositories/pg-role-repo';
import { PgStaffTenantRepo } from '@infrastructure/repositories/pg-staff-tenant-repo';
import { PgTermsAndConditionsRepo } from '@infrastructure/repositories/pg-terms-and-conditions-repo';
import { PgUser2FaRepo } from '@infrastructure/repositories/pg-user-2fa.repo';
import { PgUserMfaRepo } from '@infrastructure/repositories/pg-user-mfa-repo';
import type { IAuthorizationManagementService, IAuthorizationService } from '@intterra/authz';
import {
  addWatcherToEnforcer,
  buildAlwaysTrueAuthorizationService,
  buildCasbinAuthorizationManagementService,
  buildCasbinAuthorizationService,
  buildEnforcer,
  buildNoOptAuthorizationManagementService,
  buildRedisWatcher,
  getDefaultPGEnforcerOptions,
} from '@intterra/authz';
import { getEventLogClientConfig } from '@intterra/event-log';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import { WelcomeNotifier } from '@app/notifications/welcome-notifier';
import type { ServiceConfig } from './config';
import type { IMessagePublisher } from '@intterra/message-bus';
import { AzureServiceBusMessagePublisher } from '@intterra/message-bus';

// Define the DI container interface
// This interface specifies the services that will be available in the DI container.
export interface IdentityServiceDIContainer {
  externalUserService: IOauth2Service;
  externalAuthRepo: IOauth2Repository;
  entraUserService: IEntraService;
  entraAuthRepo: IEntraRepository;
  tenantService: ITenantService;
  userService: IUserService;
  groupService: IGroupService;
  roleService: IRoleService;
  authorizationService: IAuthorizationService;
  authorizationManagementService: IAuthorizationManagementService;
  moduleService: IModuleService;
  userMfaService: IUserMfaService;
  staffService: IStaffService;
  passwordPolicy: IPasswordPolicyService;
  defaultPasswordPolicy: IDefaultPasswordPolicyService;
  termsAndConditionsService: ITermsAndConditionsService;
  invitationService: IInvitationService;
  notificationService: INotificationService;
  bulkUserService: IBulkUserService;
  staffTenantRepo: PgStaffTenantRepo;
  user2FaService: IUser2FaService;
  welcomeNotifier: WelcomeNotifier;
  loginPolicyService: ILoginPolicyService;
  loginPolicyRepo?: ILoginPolicyRepo;
  eventLogPublisher: IMessagePublisher;
  passwordValidationService: PasswordValidationService;
}

// Create and configure the DI container
// This function initializes the DI container by setting up the database connection,
// creating repositories, and initializing services.
export async function createIdentityServiceContainer({
  config,
}: {
  config: ServiceConfig;
}): Promise<IdentityServiceDIContainer> {
  // Create database connection with PostgreSQL
  // Configure Kysely with PostgreSQL dialect and plugins for snake_case to camelCase conversion.

  const db = new Kysely<IdentityDatabase>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({
        connectionString: config.db.pgConnectionString,
      }),
    }),
    plugins: [
      new CamelCasePlugin(), // Convert snake_case to camelCase automatically
    ],
  });

  // Test database connection
  try {
    await db.selectFrom('identity.users').selectAll().limit(1).execute();
    console.log('✅ Database connection successful');
  } catch (error) {
    console.error('❌ Database connection failed:', error);
    throw error;
  }

  const eventPublisherConfig = getEventLogClientConfig();
  const eventLogPublisher = AzureServiceBusMessagePublisher.create(eventPublisherConfig);

  // Create repositories
  // Initialize the user repository using the database connection.
  const externalAuthRepository = new ExternalAuthRepository();
  const userRepo = new PgUserRepo(db);
  const tenantRepo = new PgTenantRepo(db);
  const groupRepo = new PgGroupRepo(db);
  const roleRepo = new PgRoleRepo(db);
  const moduleRepo = new PgModuleRepo(db);
  const passwordPolicyRepo = new PgPasswordRepo(db);
  const defaultPasswordPolicyRepo = new PgDefaultPasswordRepo(db);
  const termsAndConditionsRepo = new PgTermsAndConditionsRepo(db);
  const userMfaRepo = new PgUserMfaRepo(db);
  const invitationRepo = new PgInvitationRepo(db);
  const staffTenantRepo = new PgStaffTenantRepo(db);
  const notificationRepo = new PgNotificationRepo(db);
  const user2FaRepo = new PgUser2FaRepo(db);
  const loginPolicyRepo = new PgLoginPolicyRepo(db);

  // Create services

  let authorizationService: IAuthorizationService;
  let authorizationManagementService: IAuthorizationManagementService;
  if (config.auth.casbinIgnoreAuthorization === true) {
    console.warn('[authz] CASBIN authorization is DISABLED (CASBIN_IGNORE_AUTHORIZATION=true)');
    authorizationService = buildAlwaysTrueAuthorizationService();
    authorizationManagementService = buildNoOptAuthorizationManagementService();
  } else {
    // Initialize the authentication service and user service.
    const enforcerSettings = getDefaultPGEnforcerOptions();
    const enforcer = await buildEnforcer('pg', enforcerSettings);
    const redisUrlRaw = config.auth.casbinRedis;
    const redisUrl = typeof redisUrlRaw === 'string' ? redisUrlRaw.trim() : '';
    if (redisUrl !== '') {
      try {
        const watcher = await buildRedisWatcher(redisUrl);
        addWatcherToEnforcer(enforcer, watcher);
      } catch (err) {
        console.warn('[authz] Redis watcher init failed; continuing without it.', err);
      }
    }
    authorizationService = await buildCasbinAuthorizationService(enforcer);
    authorizationManagementService = await buildCasbinAuthorizationManagementService(enforcer);
  }

  const externalUserService = new ExternalAuthUserService(externalAuthRepository, userRepo, eventLogPublisher);

  // Entra auth (new)
  const entraAuthRepository = new EntraRepository();
  const entraUserService = new EntraUserService(entraAuthRepository);

  // Other services
  const userService = new UserService(
    config,
    userRepo,
    roleRepo,
    groupRepo,
    externalAuthRepository,
    authorizationService,
    tenantRepo,
  );
  const groupService = new GroupService(authorizationService, groupRepo, userRepo, roleRepo, eventLogPublisher);
  const permissionRepo = new PermissionRepository(db);
  const permissionService = new PermissionService(permissionRepo);
  const roleService = new RoleService(roleRepo, permissionService, authorizationService);
  const moduleService = new ModuleService(moduleRepo);
  const userMfaService = new UserMfaService(authorizationService, userMfaRepo);
  const passwordValidationService = new PasswordValidationService(passwordPolicyRepo, defaultPasswordPolicyRepo);
  const tenantService = new TenantService(
    authorizationService,
    tenantRepo,
    userRepo,
    externalAuthRepository,
    roleRepo,
    passwordValidationService,
    passwordPolicyRepo,
    defaultPasswordPolicyRepo,
  );
  const staffService = new StaffService(
    authorizationService,
    userRepo,
    roleRepo,
    staffTenantRepo,
    tenantRepo,
    entraUserService,
    externalAuthRepository,
  );
  // Inject authorizationService so PasswordPolicyService can call authz.enforceOrThrow
  const passwordPolicyService = new PasswordPolicyService(
    passwordPolicyRepo,
    tenantRepo,
    externalAuthRepository,
    authorizationService,
  );
  const defaultPasswordPolicyService = new DefaultPasswordPolicyService(
    defaultPasswordPolicyRepo,
    authorizationService,
  );
  const termsAndConditionsService = new TermsAndConditionsService(termsAndConditionsRepo);
  const notificationService = new NotificationService(notificationRepo, authorizationService);
  const loginPolicyService = new LoginPolicyService(
    authorizationService,
    loginPolicyRepo,
    tenantRepo,
    externalAuthRepository,
    config,
  );
  const user2FaService = new User2FaService(authorizationService, user2FaRepo, userRepo);

  const { service: nodemailerService, email: nodemailerEmail, password: nodemailerPassword } = config.nodeMailer;
  const emailService = new NodemailerEmailService(nodemailerService, nodemailerEmail, nodemailerPassword);
  const invitationNotifier = new InvitationNotifier(emailService);
  const welcomeNotifier = new WelcomeNotifier(emailService);
  const invitationService = new InvitationService(
    invitationRepo,
    roleRepo,
    groupRepo,
    invitationNotifier,
    authorizationService,
    externalAuthRepository,
    userRepo,
    tenantRepo,
  );

  // Initialize bulk user service (without external auth for direct bulk uploads)
  const bulkUserService = new BulkUserService(authorizationService, userRepo, roleRepo, groupRepo);

  // Return configured container
  // Provide the initialized services in the DI container.
  return {
    externalUserService,
    externalAuthRepo: externalAuthRepository,
    entraUserService,
    entraAuthRepo: entraAuthRepository,
    tenantService,
    userService,
    groupService,
    roleService,
    authorizationService,
    authorizationManagementService,
    moduleService,
    userMfaService,
    staffService,
    passwordPolicy: passwordPolicyService,
    defaultPasswordPolicy: defaultPasswordPolicyService,
    termsAndConditionsService,
    invitationService,
    notificationService,
    bulkUserService,
    staffTenantRepo,
    user2FaService,
    welcomeNotifier,
    loginPolicyService,
    loginPolicyRepo,
    eventLogPublisher: eventLogPublisher,
    passwordValidationService,
  };
}
