/* eslint-disable @typescript-eslint/no-unused-vars */
import type { EventLogDatabase } from '@infrastructure/database/database';
import type { IAuthorizationService } from '@intterra/authz';
import {
  addWatcherToEnforcer,
  buildAlwaysTrueAuthorizationService,
  buildCasbinAuthorizationService,
  buildEnforcer,
  buildRedisWatcher,
  getDefaultPGEnforcerOptions,
} from '@intterra/authz';
import { Mediator, createLoggingMiddleware, createTimingMiddleware } from '@intterra/mediator';
import type { ServiceConfig } from '@src/config/environment';
import { PgEventLogRepository } from '@src/infrastructure/repositories/event-log.repo.pg';
import { PgEventTypeRepository } from '@src/infrastructure/repositories/event-type.repo.pg';
import { PgRetentionPolicyRepository } from '@src/infrastructure/repositories/retention-policy.repo.pg';
import { PgPIIAccessLogRepository } from '@src/infrastructure/repositories/pii-access-log.repo.pg';
import { PgPIIClassificationRuleRepository } from '@src/infrastructure/repositories/pii-classification-rule.repo.pg';
import { PgDatabaseService } from '@src/infrastructure/services/database/pg-database-service';
import { PiiHandlerService } from '@src/infrastructure/services/pii-handler/pii-handler.service';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import type { BaseLogger } from 'pino';
import { runtimeUseCases, type Ctx, type Deps, type UseCaseKey, type UseCaseMap } from './features/use-cases';

/** Concrete mediator type for this service. */
export type EventLogServiceMediator = Mediator<Ctx, UseCaseKey, UseCaseMap>;

/** Build and return the mediator instance for this service. */
export function buildMediator(deps: Deps): EventLogServiceMediator {
  const useCases = runtimeUseCases(deps);
  return new Mediator<Ctx, UseCaseKey, UseCaseMap>({
    useCases,
    middleware: [
      createLoggingMiddleware(),
      createTimingMiddleware(),
    ],
  });
}

export interface EventLogServiceDIContainer extends Deps {
  database: Kysely<EventLogDatabase>;
  mediator: EventLogServiceMediator;
}

// Create and configure the DI container
export async function createEventLogServiceContainer({
  config,
  logger,
}: {
  config: ServiceConfig;
  logger: BaseLogger;
}): Promise<EventLogServiceDIContainer> {
  const { auth: authConfig, db: dbConfig } = config;

  // Create database connection with PostgreSQL
  const db = new Kysely<EventLogDatabase>({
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
    await db.selectNoFrom(eb => eb.val(1).as('test')).executeTakeFirst();
    logger.info('✅ Database connection successful');
  } catch (error) {
    logger.error('❌ Database connection failed:', error);
    throw error;
  }

  // Create authorization service
  let authorizationService: IAuthorizationService;
  if (authConfig.casbinIgnoreAuthorization === true) {
    console.warn('[authz] CASBIN authorization is DISABLED (CASBIN_IGNORE_AUTHORIZATION=true)');
    authorizationService = buildAlwaysTrueAuthorizationService();
  } else {
    const enforcerSettings = getDefaultPGEnforcerOptions();
    const enforcer = await buildEnforcer('pg', enforcerSettings);
    authorizationService = await buildCasbinAuthorizationService(enforcer);

    // Setup Redis watcher if configured
    const redisUrlRaw = authConfig.casbinRedis;
    const redisUrl = typeof redisUrlRaw === 'string' ? redisUrlRaw.trim() : '';
    if (redisUrl !== '' && config.server.nodeEnv !== 'test') {
      try {
        const watcher = await buildRedisWatcher(redisUrl);
        addWatcherToEnforcer(enforcer, watcher);
      } catch (err) {
        logger.warn('[authz] Redis watcher init failed; continuing without it.', err);
      }
    }
  }

  // Create repositories
  const eventLogRepository = new PgEventLogRepository(db);
  const eventTypeRepository = new PgEventTypeRepository(db);
  const retentionPolicyRepository = new PgRetentionPolicyRepository(db);
  const piiAccessLogRepository = new PgPIIAccessLogRepository(db);
  const piiClassificationRuleRepository = new PgPIIClassificationRuleRepository(db);

  // Create infrastructure services
  const piiHandler = new PiiHandlerService();
  const databaseService = new PgDatabaseService(db);

  // Build dependencies
  const deps: Deps = {
    eventLogRepository,
    eventTypeRepository,
    retentionPolicyRepository,
    piiAccessLogRepository,
    piiClassificationRuleRepository,
    authorizationService,
    piiHandler,
    databaseService,
    // serviceBusConsumer is optional and set later if configured
  };

  // Build mediator
  const mediator = buildMediator(deps);

  // Return configured container
  return {
    ...deps,
    database: db,
    mediator,
  };
}
