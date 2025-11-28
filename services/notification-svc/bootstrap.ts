import type { IAuthorizationService } from '@intterra/authz';
import {
  addWatcherToEnforcer,
  buildAlwaysTrueAuthorizationService,
  buildCasbinAuthorizationService,
  buildEnforcer,
  buildRedisWatcher,
  getDefaultPGEnforcerOptions,
} from '@intterra/authz';
import {
  createEventLogPublisher,
  createEventPublisherMiddleware,
  getEventLogClientConfig,
  type Ctx,
  type IEventLogPublisher,
} from '@intterra/event-log';
import { Mediator, createLoggingMiddleware, createTimingMiddleware } from '@intterra/mediator';
import type { ServiceConfig } from '@src/config';
import type { NotificationDatabase } from '@infrastructure/database/database';
import { PgDatabaseService } from '@infrastructure/services/database/pg-database-service';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import type { BaseLogger } from 'pino';
import { runtimeUseCases, type Deps as UseCaseDeps, type UseCaseKey, type UseCaseMap } from './features/use-cases';

/** Concrete mediator type for this service. */
export type NotificationServiceMediator = Mediator<Ctx, UseCaseKey, UseCaseMap>;

export type Deps = UseCaseDeps & { eventLogPublisher: IEventLogPublisher };

/** Build and return the mediator instance for this service. */
export function buildMediator(deps: Deps): NotificationServiceMediator {
  const useCases = runtimeUseCases(deps);
  const { eventLogPublisher } = deps;
  return new Mediator<Ctx, UseCaseKey, UseCaseMap>({
    useCases,
    middleware: [
      createLoggingMiddleware(),
      createTimingMiddleware(),
      createEventPublisherMiddleware({
        publisher: eventLogPublisher,
        logPublishErrors: true,
        throwOnPublishError: false,
      }),
    ],
  });
}

export interface NotificationServiceDIContainer extends Deps {
  authorizationService: IAuthorizationService;
}

// Create and configure the DI container
export async function createNotificationServiceContainer({
  config,
  logger,
}: {
  config: ServiceConfig;
  logger: BaseLogger;
}): Promise<NotificationServiceDIContainer> {
  const { auth: authConfig, db: dbConfig } = config;

  // Create database connection with PostgreSQL
  const db = new Kysely<NotificationDatabase>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({
        connectionString: dbConfig.pgConnectionString,
      }),
    }),
    plugins: [
      new CamelCasePlugin(), // Convert snake_case to camelCase automatically
    ],
  });

  // Test database connection
  try {
    await db.selectFrom('notification.notification_feed').selectAll().limit(1).execute();
    console.log('✅ Database connection successful');
  } catch (error) {
    console.error('❌ Database connection failed:', error);
    throw error;
  }

  // Create event publisher
  const eventPublisherConfig = getEventLogClientConfig();
  const eventLogPublisher = await createEventLogPublisher(eventPublisherConfig);

  // Create database service
  const dbService = new PgDatabaseService(db);

  // Create authorization service
  let authorizationService: IAuthorizationService;
  if (config.auth.casbinIgnoreAuthorization === true) {
    console.warn('[authz] CASBIN authorization is DISABLED (CASBIN_IGNORE_AUTHORIZATION=true)');
    authorizationService = buildAlwaysTrueAuthorizationService();
  } else {
    const enforcerSettings = getDefaultPGEnforcerOptions();
    const enforcer = await buildEnforcer('pg', enforcerSettings);
    authorizationService = await buildCasbinAuthorizationService(enforcer);

    // Setup Redis watcher if configured
    const redisUrlRaw = authConfig.casbinRedis;
    const redisUrl = typeof redisUrlRaw === 'string' ? redisUrlRaw.trim() : '';
    if (redisUrl !== '') {
      try {
        const watcher = await buildRedisWatcher(redisUrl);
        addWatcherToEnforcer(enforcer, watcher);
      } catch (err) {
        logger.warn('[authz] Redis watcher init failed; continuing without it.', err);
      }
    }
  }

  // Return configured container
  return {
    authorizationService,
    dbService,
    eventLogPublisher,
  };
}
