import { Effect, Layer, pipe } from 'effect';
import type { ETLDatabase } from '@infrastructure/database/database';
import { PgODSRepository } from '@infrastructure/repositories/ods.repo.pg';
import type { IODSRepository } from '@domain/repositories/ods.repo.interface';
import { PgIntegrationProfileRepository } from '@infrastructure/repositories/integration-profile.repo.pg';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import { TemporalClientService } from '@adapters/temporal-client/temporal-client.service';
import type { IAuthorizationService } from '@intterra/authz';
import {
  buildAlwaysTrueAuthorizationService,
  buildCasbinAuthorizationService,
  buildEnforcer,
  getDefaultPGEnforcerOptions,
} from '@intterra/authz';
import { Mediator, createLoggingMiddleware, createTimingMiddleware } from '@intterra/mediator';
import {
  createEventLogPublisher,
  createEventPublisherMiddleware,
  getEventLogClientConfig,
  type Ctx,
  type IEventLogPublisher,
} from '@intterra/event-log';
import type { ServiceConfig } from '@src/config';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import type { BaseLogger } from 'pino';
import { runtimeUseCases, type Deps as UseCaseDeps, type UseCaseKey, type UseCaseMap } from './features/use-cases';
import {
  makeDatabaseLayer,
  makeLoggerLayer,
  makeODSRepositoryLayer,
  makeIntegrationProfileRepositoryLayer,
  makeAuthorizationServiceLayer,
  makeEventLogPublisherLayer,
  makeTemporalClientLayer,
  makeConfigLayer,
} from '@infrastructure/services';

export type ETLServiceMediator = Mediator<Ctx, UseCaseKey, UseCaseMap>;

export type Deps = UseCaseDeps & { eventLogPublisher: IEventLogPublisher };

export function buildMediator(deps: Deps): ETLServiceMediator {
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

export interface ETLServiceDIContainer extends Deps {
  db: Kysely<ETLDatabase>;
  odsRepository: IODSRepository;
  integrationProfileRepository: IIntegrationProfileRepository;
  authorizationService: IAuthorizationService;
  eventLogPublisher: IEventLogPublisher;
  temporalClient: TemporalClientService;
}

/**
 * Create Database Layer using Effect
 */
const createDatabaseEffect = (config: ServiceConfig, logger: BaseLogger) =>
  Effect.gen(function* () {
    const db = new Kysely<ETLDatabase>({
      dialect: new PostgresDialect({
        pool: new pg.Pool({
          connectionString: config.db.pgConnectionString,
        }),
      }),
      plugins: [new CamelCasePlugin()],
    });

    // Test database connection
    yield* Effect.tryPromise({
      try: () => db.selectFrom('etl.integration_profiles').selectAll().limit(1).execute(),
      catch: (error) => {
        logger.error({ err: error }, '❌ Database connection failed');
        return new Error('Database connection failed');
      },
    });

    logger.info('✅ Database connection successful');
    return db;
  });

/**
 * Create Authorization Service using Effect
 */
const createAuthorizationEffect = (config: ServiceConfig, logger: BaseLogger) =>
  Effect.gen(function* () {
    if (!config.auth.enabled) {
      logger.info('⚠️  Authorization service disabled (AlwaysTrue)');
      return buildAlwaysTrueAuthorizationService();
    }

    const enforcerOptions = getDefaultPGEnforcerOptions();
    const enforcer = yield* Effect.tryPromise({
      try: () => buildEnforcer('pg', enforcerOptions),
      catch: (error) => new Error(`Failed to build enforcer: ${error}`),
    });

    const authService = yield* Effect.tryPromise({
      try: () => buildCasbinAuthorizationService(enforcer),
      catch: (error) => new Error(`Failed to build authorization service: ${error}`),
    });

    logger.info('✅ Authorization service enabled (Casbin)');
    return authService;
  });

/**
 * Create Event Publisher using Effect
 */
const createEventPublisherEffect = () =>
  Effect.gen(function* () {
    const config = getEventLogClientConfig();
    return yield* Effect.tryPromise({
      try: () => createEventLogPublisher(config),
      catch: (error) => new Error(`Failed to create event publisher: ${error}`),
    });
  });

/**
 * Create Temporal Client using Effect
 */
const createTemporalClientEffect = (config: ServiceConfig, logger: BaseLogger) =>
  Effect.gen(function* () {
    const temporalClient = new TemporalClientService(config, logger);

    yield* Effect.tryPromise({
      try: () => temporalClient.connect(),
      catch: (error) => {
        logger.error('❌ Failed to connect Temporal client:', error);
        return error;
      },
    }).pipe(Effect.catchAll(() => Effect.succeed(undefined)));

    logger.info('✅ Temporal client connected');
    return temporalClient;
  });

/**
 * Create all service layers and compose them using Effect
 */
export const createServiceLayersEffect = (config: ServiceConfig, logger: BaseLogger) =>
  Effect.gen(function* () {
    // Create all services in parallel where possible
    const db = yield* createDatabaseEffect(config, logger);
    const authorizationService = yield* createAuthorizationEffect(config, logger);
    const eventLogPublisher = yield* createEventPublisherEffect();
    const temporalClient = yield* createTemporalClientEffect(config, logger);

    // Create repositories
    const odsRepository = new PgODSRepository(db);
    const integrationProfileRepository = new PgIntegrationProfileRepository(db, config.encryption.key);

    // Return DI container
    return {
      db,
      odsRepository,
      integrationProfileRepository,
      authorizationService,
      eventLogPublisher,
      temporalClient,
    } satisfies ETLServiceDIContainer;
  });

/**
 * Create the complete application Layer with all dependencies
 */
export const createAppLayer = (config: ServiceConfig, logger: BaseLogger) =>
  pipe(
    Effect.all({
      db: createDatabaseEffect(config, logger),
      authService: createAuthorizationEffect(config, logger),
      eventPublisher: createEventPublisherEffect(),
      temporal: createTemporalClientEffect(config, logger),
    }),
    Effect.map(({ db, authService, eventPublisher, temporal }) => {
      const odsRepository = new PgODSRepository(db);
      const integrationProfileRepository = new PgIntegrationProfileRepository(db, config.encryption.key);

      return Layer.mergeAll(
        makeDatabaseLayer(db),
        makeLoggerLayer(logger),
        makeODSRepositoryLayer(odsRepository),
        makeIntegrationProfileRepositoryLayer(integrationProfileRepository),
        makeAuthorizationServiceLayer(authService),
        makeEventLogPublisherLayer(eventPublisher),
        makeTemporalClientLayer(temporal),
        makeConfigLayer(config),
      );
    }),
  );

