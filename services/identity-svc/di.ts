/* v8 ignore start */
// Import necessary types and services
import type {
  IOauth2Service,
  IOauth2Repository,
  IUserService,
  IGroupService,
  IRoleService,
  IModuleService,
  IUserMfaService,
  IStaffService,
  IPasswordPolicyService,
  ITermsAndConditionsService,
  INotificationService,
  IUser2FaService,
} from '@domain/interfaces';
import type { IInvitationService } from '@domain/interfaces/invitation-service';
import type { IDefaultPasswordPolicyService } from '@domain/interfaces/default-password-service';
import { ExternalAuthUserService } from '@app/services/oauth2';
import { ExternalAuthRepository } from '@infrastructure/oauth2/oauth2-repo';
import type { ITenantService } from '@domain/interfaces';
import { PgTenantRepo } from '@infrastructure/repositories/pg-tenant-repo';

import type { IdentityDatabase } from '@infrastructure/database/database';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import {
  PgGroupRepo,
  PgModuleRepo,
  PgUserRepo,
  PgPasswordRepo,
} from '@infrastructure/repositories';
import { PgDefaultPasswordRepo } from '@infrastructure/repositories/default-password-policy.repo.pg';
import { PgTermsAndConditionsRepo } from '@infrastructure/repositories/pg-terms-and-conditions-repo';
import { PgUserMfaRepo } from '@infrastructure/repositories/pg-user-mfa-repo';
import { PgInvitationRepo } from '@infrastructure/repositories/pg-invitation-repo';
import {
  GroupService,
  TenantService,
  UserService,
  RoleService,
  ModuleService,
  PasswordPolicyService,
  UserMfaService,
} from '@app/services';
import { DefaultPasswordPolicyService } from '@app/services/default-password-policy.service';
import { TermsAndConditionsService } from '@app/services/terms-and-conditions';
// import { PgUserRepo } from '@infrastructure/repositories';
// import { TenantService, UserService } from '@app/services';
import { PgRoleRepo } from '@infrastructure/repositories/pg-role-repo';
import {
  buildEnforcer,
  buildCasbinAuthorizationService,
  buildAlwaysTrueAuthorizationService,
  buildCasbinAuthorizationManagementService,
  getDefaultPGEnforcerOptions,
  buildRedisWatcher,
  addWatcherToEnforcer,
  buildNoOptAuthorizationManagementService,
} from '@intterra/authz';
import type { IAuthorizationManagementService, IAuthorizationService } from '@intterra/authz';

// Entra imports
import type { IEntraService, IEntraRepository } from '@domain/interfaces';
import { EntraRepository } from '@infrastructure/oauth2/entra-repo';
import { EntraUserService } from '@app/services/entra';
import { StaffService } from '@app/services/staff';
import { InvitationService } from '@app/services/invitation';
import { NodemailerEmailService } from '@infrastructure/email/nodemailer-email';
import { InvitationNotifier } from '@app/notifications/invitation-notifier';
import { PermissionRepository } from '@infrastructure/repositories/permission-repo';
import { PermissionService } from '@app/services/permission';
import { NotificationService } from '@app/services/notifications';
import { PgNotificationRepo } from '@infrastructure/repositories/pg-notification-repo';
import { PgStaffTenantRepo } from '@infrastructure/repositories/pg-staff-tenant-repo';
import { User2FaService } from '@app/services/user-2fa.service';
import { PgUser2FaRepo } from '@infrastructure/repositories/pg-user-2fa.repo';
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
  staffTenantRepo: PgStaffTenantRepo;
  user2FaService: IUser2FaService;
}

// Create and configure the DI container
// This function initializes the DI container by setting up the database connection,
// creating repositories, and initializing services.
export async function createIdentityServiceContainer(): Promise<IdentityServiceDIContainer> {
  // Run migrations first (optional - you can also run them separately)
  // if (process.env.AUTO_MIGRATE === 'true') {
  //   console.log('🔄 Auto-migration enabled, running migrations...');
  //   await runMigrations();
  // }

  // Create database connection with PostgreSQL
  // Configure Kysely with PostgreSQL dialect and plugins for snake_case to camelCase conversion.

  const db = new Kysely<IdentityDatabase>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({
        connectionString: process.env.PG_CONNECTION_STRING,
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

  // Create services

  const ignoreAuthorization = (process.env.CASBIN_IGNORE_AUTHORIZATION ?? 'true') === 'true';

  let authorizationService: IAuthorizationService;
  let authorizationManagementService: IAuthorizationManagementService;
  if (ignoreAuthorization) {
    console.warn('[authz] CASBIN authorization is DISABLED (CASBIN_IGNORE_AUTHORIZATION=true)');
    authorizationService = buildAlwaysTrueAuthorizationService();
    authorizationManagementService = buildNoOptAuthorizationManagementService();
  } else {
    // Initialize the authentication service and user service.
    const enforcerSettings = getDefaultPGEnforcerOptions();
    const enforcer = await buildEnforcer('pg', enforcerSettings);
    const redisUrlRaw = process.env.CASBIN_REDIS;
    const redisUrl = typeof redisUrlRaw === 'string' ? redisUrlRaw.trim() : '';
    if (redisUrl !== '' && process.env.NODE_ENV !== 'test') {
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

  const externalUserService = new ExternalAuthUserService(externalAuthRepository, userRepo);

  // Entra auth (new)
  const entraAuthRepository = new EntraRepository();
  const entraUserService = new EntraUserService(entraAuthRepository);

  // Other services
  const userService = new UserService(
    userRepo,
    roleRepo,
    groupRepo,
    externalAuthRepository,
    tenantRepo,
  );
  const groupService = new GroupService(authorizationService, groupRepo, userRepo);
  const tenantService = new TenantService(
    authorizationService,
    tenantRepo,
    userRepo,
    externalAuthRepository,
    roleRepo,
  );
  const permissionRepo = new PermissionRepository(db);
  const permissionService = new PermissionService(permissionRepo);
  const roleService = new RoleService(roleRepo, permissionService, authorizationService);
  const moduleService = new ModuleService(moduleRepo);
  const userMfaService = new UserMfaService(authorizationService, userMfaRepo);
  const staffService = new StaffService(
    authorizationService,
    userRepo,
    roleRepo,
    groupRepo,
    externalAuthRepository,
    tenantRepo,
    staffTenantRepo,
  );
  // Inject authorizationService so PasswordPolicyService can call authz.enforceOrThrow
  const passwordPolicyService = new PasswordPolicyService(passwordPolicyRepo, authorizationService);
  const defaultPasswordPolicyService = new DefaultPasswordPolicyService(
    defaultPasswordPolicyRepo,
    authorizationService,
  );
  const termsAndConditionsService = new TermsAndConditionsService(termsAndConditionsRepo);
  const notificationService = new NotificationService(notificationRepo, authorizationService);
  const user2FaService = new User2FaService(authorizationService, user2FaRepo);

  // Get nodemailer configuration from environment
  const nodemailerService = process.env.NODEMAILER_SERVICE;
  const nodemailerEmail = process.env.NODEMAILER_EMAIL;
  const nodemailerPassword = process.env.NODEMAILER_PASSWORD;

  if (
    nodemailerService == null ||
    nodemailerService === '' ||
    nodemailerEmail == null ||
    nodemailerEmail === '' ||
    nodemailerPassword == null ||
    nodemailerPassword === ''
  ) {
    throw new Error(
      'Nodemailer environment variables (NODEMAILER_SERVICE, NODEMAILER_EMAIL, NODEMAILER_PASSWORD) are required',
    );
  }

  const emailService = new NodemailerEmailService(
    nodemailerService,
    nodemailerEmail,
    nodemailerPassword,
  );
  const invitationNotifier = new InvitationNotifier(emailService);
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
    staffTenantRepo,
    user2FaService,
  };
}
