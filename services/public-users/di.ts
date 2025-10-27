/* v8 ignore start */
import { OtpService } from '@app/services';
import { UserService } from '@app/services/user';
import type { IFirebaseAuthService, IOtpService, IUserService } from '@domain/interfaces';
import type { PublicUsersDB } from '@infrastructure/database/database';
import { NodemailerEmailService } from '@infrastructure/email/nodemailer-email';
import { PgOtpRepository, PgUserRepo } from '@infrastructure/repositories';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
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
import { NotificationSettingsService } from '@app/services/notification-settings';
import { PgNotificationSettingsRepository } from '@infrastructure/repositories/pg-notification-settings-repo';
import type { INotificationSettingsService } from '@domain/interfaces/notification-settings-service.interface';
import type { IPushNotificationDeviceService } from '@domain/interfaces/push-notification-devices-service.interface';
import { PushNotificationDeviceServiceImpl } from '@app/services/push-notification-device';
import { PgPushNotificationDevicesRepository } from '@infrastructure/repositories/pg-push-notification-device-repo';
import {
  addWatcherToEnforcer,
  buildAlwaysTrueAuthorizationService,
  buildCasbinAuthorizationService,
  buildEnforcer,
  buildRedisWatcher,
  getDefaultPGEnforcerOptions,
  type IAuthorizationService,
} from '@intterra/authz';
import pg from 'pg';
import { ConfigurationError } from '@intterra/errors';
import { AzureEventHubLocationPublisher } from '@infrastructure/event-publishers/azure-eventhub-location-publisher';
import type { ILocationEventPublisher } from '@domain/interfaces';

// Define the DI container interface
// This interface specifies the services that will be available in the DI container.
export interface PublicUsersAPIDIContainer {
  userService: IUserService;
  otpService: IOtpService;
  googleAuthService: IGoogleAuthService;
  firebaseAuthService: IFirebaseAuthService;
  externalAuthService: IExternalAuthService;
  policiesService: PoliciesService;
  locationService: LocationService;

  registerUserUseCase: RegisterUserUseCase;
  cacheService: RedisCacheService;
  notificationSettingsService: INotificationSettingsService;
  pushNotificationDeviceService: IPushNotificationDeviceService;
  authorizationService: IAuthorizationService;
  locationEventPublisher: ILocationEventPublisher;
}

// Create and configure the DI container
// This function initializes the DI container by setting up the database connection,
// creating repositories, and initializing services.
export async function createPublicUsersAPIContainer(): Promise<PublicUsersAPIDIContainer> {
  // Create database connection with PostgreSQL
  const connectionString = process.env.PG_CONNECTION_STRING;
  if (connectionString == null) {
    throw new ConfigurationError('PG_CONNECTION_STRING must be set');
  }
  // Configure Kysely with PostgreSQL dialect and plugins for snake_case to camelCase conversion.
  const db = new Kysely<PublicUsersDB>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({
        connectionString: connectionString,
      }),
    }),
    plugins: [new CamelCasePlugin()],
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
  const policiesRepo = new PoliciesRepository(db);
  const locationRepo = new LocationRepository(db);

  // Initialize infrastructure services at startup
  const cacheService = new RedisCacheService();
  await cacheService.initialize();

  // Create stores using injected cache service
  const tokenStore = new RedisTokenStore(cacheService);

  // Create services with proper dependency injection
  const emailService = new NodemailerEmailService();
  const otpService = new OtpService(otpRepo, emailService, userRepo, tokenStore);
  const userService = new UserService(userRepo, tokenStore, emailService, otpService);
  const googleAuthService = new GoogleAuthService();
  const firebaseAuthService = new FirebaseAuthService();
  const externalAuthService = new ExternalAuthService(
    userRepo,
    googleAuthService,
    firebaseAuthService,
    tokenStore,
  );
  const policiesService = new PoliciesService(policiesRepo);

  // Initialize the authentication service and user service.
  let authorizationService: IAuthorizationService;
  const ignoreAuthorization = (process.env.CASBIN_IGNORE_AUTHORIZATION ?? 'true') === 'true';
  if (ignoreAuthorization) {
    console.warn('[authz] CASBIN authorization is DISABLED (CASBIN_IGNORE_AUTHORIZATION=true)');
    authorizationService = buildAlwaysTrueAuthorizationService();
  } else {
    // Initialize the authentication service and user service.
    const enforcerSettings = getDefaultPGEnforcerOptions();
    const enforcer = await buildEnforcer('pg', enforcerSettings);
    const redisUrlRaw = process.env.CASBIN_REDIS;
    const redisUrl = typeof redisUrlRaw === 'string' ? redisUrlRaw.trim() : '';
    if (redisUrl !== '' && process.env.NODE_ENV !== 'test') {
      try {
        const watcher = await buildRedisWatcher(redisUrl);
        // Add the default watcher so this instance reloads policy
        // if it is updated by another service
        addWatcherToEnforcer(enforcer, watcher);

        // Example method to load only policies that apply to this service
        // For this to work, this adapter that enables filtered policies
        // is required - https://github.com/touchifyapp/casbin-pg-adapter
        // addWatcherToEnforcer(enforcer, watcher, async e => {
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
      } catch (err) {
        console.warn('[authz] Redis watcher init failed; continuing without it.', err);
      }
    }
    authorizationService = await buildCasbinAuthorizationService(enforcer);
  }

  const locationService = new LocationService(locationRepo);

  // Initialize Azure Event Hub publisher for location updates
  // Declare before initialization to enable cleanup in catch block
  let locationEventPublisher: ILocationEventPublisher | undefined;

  try {
    const eventHubConnectionString = process.env.EH_CONN;
    if (eventHubConnectionString == null) {
      throw new ConfigurationError('EH_CONN must be set');
    }
    const eventHubName = process.env.EH_LOCATIONS ?? 'locations-eh';
    locationEventPublisher = new AzureEventHubLocationPublisher(
      eventHubConnectionString,
      eventHubName,
    );

    // Verify Event Hub connection during startup (fail fast if misconfigured)
    console.log('🔍 Verifying Azure Event Hub connection...');
    await locationEventPublisher.checkConnection();
    console.log('✅ Azure Event Hub connection verified');

    // Warm up Event Hub connection to avoid cold start latency on first request
    // This establishes the AMQP connection pool and sender links
    console.log('🔥 Warming up Azure Event Hub connection...');
    await locationEventPublisher.warmup();
    console.log('✅ Azure Event Hub connection warmed up');

    // Create use cases
    const registerUserUseCase = new RegisterUserUseCase(userService, otpService);

    // Initialize notification settings service
    const notificationSettingsRepo = new PgNotificationSettingsRepository(db);
    const notificationSettingsService = new NotificationSettingsService(notificationSettingsRepo);
    // Initialize push notification device service
    const pushNotificationDevicesRepo = new PgPushNotificationDevicesRepository(db);
    const pushNotificationSettingsRepository = new PgNotificationSettingsRepository(db);
    const pushNotificationDeviceService = new PushNotificationDeviceServiceImpl(
      pushNotificationDevicesRepo,
      pushNotificationSettingsRepository,
    );

    // Return configured container only after successful initialization
    // Provide the initialized services in the DI container.
    return {
      userService,
      otpService,
      googleAuthService,
      firebaseAuthService,
      externalAuthService,
      policiesService,
      locationService,

      registerUserUseCase,
      cacheService,
      notificationSettingsService,
      pushNotificationDeviceService,
      authorizationService,
      locationEventPublisher,
    };
  } catch (error) {
    // Cleanup partially-initialized resources on error
    console.error('❌ DI container initialization failed, cleaning up resources...');

    // Close long-lived resources in reverse order of creation
    if (locationEventPublisher != null) {
      try {
        await locationEventPublisher.close();
        console.log('✅ Event Hub publisher closed');
      } catch (closeError) {
        console.error('⚠️ Failed to close Event Hub publisher:', closeError);
      }
    }

    try {
      await cacheService.disconnect();
      console.log('✅ Cache service disconnected');
    } catch (closeError) {
      console.error('⚠️ Failed to disconnect cache service:', closeError);
    }

    // Rethrow the original error after cleanup
    throw error;
  }
}

// Graceful shutdown function
export async function closePublicUsersAPIContainer(
  container: PublicUsersAPIDIContainer,
): Promise<void> {
  await container.cacheService.disconnect();
  await container.locationEventPublisher.close();
}
