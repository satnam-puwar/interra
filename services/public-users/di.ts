/* v8 ignore start */
// Import necessary types and services
// import type { IUserService, IOtpService } from '@domain/interfaces';
import { OtpService } from '@app/services';
import { UserService } from '@app/services/user';
import type { IFirebaseAuthService, IOtpService, IUserService } from '@domain/interfaces';
import type { PublicUsersDB } from '@infrastructure/database/database';
import { NodemailerEmailService } from '@infrastructure/email/nodemailer-email';
import { PgOtpRepository, PgUserRepo } from '@infrastructure/repositories';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
// Update the import path to match your actual file structure, for example:
import { FirebaseAuthService, GoogleAuthService } from '@app/services';
import { ExternalAuthService } from '@app/services/external-auth'; // Adjust path
import { PoliciesService } from '@app/services/policies';
import { LocationService } from '@app/services/location';
import { LocationRepository } from '@infrastructure/repositories/location-repo';
import { RegisterUserUseCase } from '@app/use-cases';
import type { IExternalAuthService, IGoogleAuthService } from '@domain/interfaces';
import { RedisCacheService } from '@infrastructure/cache/redis-cache-service';
import { PoliciesRepository } from '@infrastructure/repositories/policies-repo';
import { RedisTokenStore } from '@infrastructure/stores/redis-token-store';
import {
  addWatcherToEnforcer,
  buildAlwaysTrueAuthorizationService,
  buildCasbinAuthorizationService,
  buildEnforcer,
  type IAuthorizationService,
} from '@intterra/authz';
import pg from 'pg';
import { SERVICE_NAME } from 'service-name';

// Define the DI container interface
// This interface specifies the services that will be available in the DI container.
export interface PublicUsersAPIDIContainer {
  userService: IUserService;
  otpService: IOtpService;
  googleAuthService: IGoogleAuthService; // Google Auth Service
  firebaseAuthService: IFirebaseAuthService; // Firebase Auth Service (for Apple)
  externalAuthService: IExternalAuthService; // Updated to support both Google and Apple
  policiesService: PoliciesService; // <-- Add this line
  locationService: LocationService;

  registerUserUseCase: RegisterUserUseCase; // Use case for user registration
  cacheService: RedisCacheService; // For graceful shutdown
  authorizationService: IAuthorizationService;
}

// Create and configure the DI container
// This function initializes the DI container by setting up the database connection,
// creating repositories, and initializing services.
export async function createPublicUsersAPIContainer(): Promise<PublicUsersAPIDIContainer> {
  // Create database connection with PostgreSQL
  // Configure Kysely with PostgreSQL dialect and plugins for snake_case to camelCase conversion.
  const db = new Kysely<PublicUsersDB>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({
        connectionString: process.env['PG-CONNECTION-STRING'],
        // connectionString:'postgresql://postgres:password@localhost:5432/public_users'
      }),
    }),
    plugins: [
      new CamelCasePlugin(), // Convert snake_case to camelCase automatically
    ],
  });

  // Test database connection
  try {
    await db.selectFrom('public_users.users').selectAll().limit(1).execute();
    console.log('✅ Database connection successful');
  } catch (error) {
    console.error('❌ Database connection failed:', error);
    throw error;
  }

  // Create repositories
  // Initialize the user repository using the database connection.
  const userRepo = new PgUserRepo(db);
  const otpRepo = new PgOtpRepository(db);
  const policiesRepo = new PoliciesRepository(db); // <-- Add this line
  const locationRepo = new LocationRepository(db); // <-- Add this line

  // Initialize infrastructure services at startup
  const cacheService = new RedisCacheService();
  await cacheService.initialize();

  // Create stores using injected cache service
  const tokenStore = new RedisTokenStore(cacheService);

  // Create services with proper dependency injection
  const emailService = new NodemailerEmailService();
  const otpService = new OtpService(otpRepo, emailService, userRepo);
  const userService = new UserService(userRepo, tokenStore, emailService, otpService);
  const googleAuthService = new GoogleAuthService();
  const firebaseAuthService = new FirebaseAuthService();
  const externalAuthService = new ExternalAuthService(
    userRepo,
    googleAuthService,
    firebaseAuthService,
  );
  const policiesService = new PoliciesService(policiesRepo);
  // Initialize the authentication service and user service.
  const enforcer = await buildEnforcer('pg');

  // Example method to load only policies that apply to this service
  // For this to work, this adapter that enables filtered policies
  // is required - https://github.com/touchifyapp/casbin-pg-adapter
  // await addWatcherToEnforcer(enforcer, async e => {
  //   console.log('Policy change detected, reloading policies');

  //   // load the fine policies limited
  //   await e.loadFilteredPolicy({ ptype: 'p', v4: SERVICE_NAME });
  //   const fineGrainedPolicies = await enforcer.getPolicy();

  //   // load the coarse policies
  //   await e.loadFilteredPolicy({ ptype: 'p2', v4: SERVICE_NAME });
  //   const coarsePolicies = await enforcer.getPolicy();

  //   const allPolicies = [...fineGrainedPolicies, ...coarsePolicies];

  //   // Remove all current policies from memory
  //   e.clearPolicy();
  //   // Load only the policies this service needs
  //   await e.addPolicies(allPolicies);

  //   console.log('policy reload completed');
  // });

  const ignoreAuthorization = (process.env.CASBIN_IGNORE_AUTHORIZATION ?? 'true') === 'true';
  const authorizationService = ignoreAuthorization
    ? buildAlwaysTrueAuthorizationService()
    : await buildCasbinAuthorizationService(enforcer);
    
  const locationService = new LocationService(locationRepo);

  // Create use cases
  const registerUserUseCase = new RegisterUserUseCase(userService, otpService);

  // Return configured container
  // Provide the initialized services in the DI container.
  return {
    userService,
    otpService,
    googleAuthService, // Provide Google service
    firebaseAuthService, // Provide Firebase service
    externalAuthService, // Provide updated external auth service
    policiesService, // <-- Add this line
    locationService, // <-- Add this line

    registerUserUseCase, // Provide use case
    cacheService, // For graceful shutdown
    authorizationService,
  };
}

// Graceful shutdown function
export async function closePublicUsersAPIContainer(
  container: PublicUsersAPIDIContainer,
): Promise<void> {
  await container.cacheService.disconnect();
}
