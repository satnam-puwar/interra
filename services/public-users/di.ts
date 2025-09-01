/* v8 ignore start */
// Import necessary types and services
// import type { IUserService, IOtpService } from '@domain/interfaces';
import type { IUserService, IOtpService, IFirebaseAuthService } from '@domain/interfaces';
import { UserService } from '@app/services/user';
import { OtpService } from '@app/services';
import type { PublicUsersDB } from '@infrastructure/database/database';
import { PgUserRepo, PgOtpRepository } from '@infrastructure/repositories';
import { NodemailerEmailService } from '@infrastructure/email/nodemailer-email';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
// Update the import path to match your actual file structure, for example:
import pg from 'pg';
import { ExternalAuthService } from '@app/services/external-auth'; // Adjust path
import type { IGoogleAuthService, IExternalAuthService } from '@domain/interfaces';
import { GoogleAuthService, FirebaseAuthService } from '@app/services';
import { PoliciesService } from '@app/services/policies';
import { LocationService } from '@app/services/location';
import { PoliciesRepository } from '@infrastructure/repositories/policies-repo';
import { LocationRepository } from '@infrastructure/repositories/location-repo';
import { RegisterUserUseCase } from '@app/use-cases';
import { RedisCacheService } from '@infrastructure/cache/redis-cache-service';
import { RedisTokenStore } from '@infrastructure/stores/redis-token-store';
import { NotificationSettingsService } from '@app/services/notification-settings';
import { PgNotificationSettingsRepository } from '@infrastructure/repositories/pg-notification-settings-repo';
import type { INotificationSettingsService } from '@domain/interfaces/notification-settings-service.interface';
import type { IPushNotificationDeviceService } from '@domain/interfaces/push-notification-devices-service.interface';
import { PushNotificationDeviceServiceImpl } from '@app/services/push-notification-device';
import { PgPushNotificationDevicesRepository } from '@infrastructure/repositories/pg-push-notification-device-repo';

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
  notificationSettingsService: INotificationSettingsService;
  pushNotificationDeviceService: IPushNotificationDeviceService;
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
  const locationService = new LocationService(locationRepo);

  // Create use cases
  const registerUserUseCase = new RegisterUserUseCase(userService, otpService);

  // Initialize notification settings service
  const notificationSettingsRepo = new PgNotificationSettingsRepository(db);
  const notificationSettingsService = new NotificationSettingsService(notificationSettingsRepo);
  // Initialize push notification device service
  const pushNotificationDevicesRepo = new PgPushNotificationDevicesRepository(db);
  const pushNotificationDeviceService = new PushNotificationDeviceServiceImpl(
    pushNotificationDevicesRepo,
  );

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
    notificationSettingsService, // Provide notification settings service
    pushNotificationDeviceService, // Provide push notification device service
  };
}

// Graceful shutdown function
export async function closePublicUsersAPIContainer(
  container: PublicUsersAPIDIContainer,
): Promise<void> {
  await container.cacheService.disconnect();
}
