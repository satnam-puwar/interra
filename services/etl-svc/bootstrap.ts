/**
 * Bootstrap & Dependency Injection
 *
 * This file creates and wires up all service dependencies.
 * Includes database setup, repositories, and service layer integration.
 */

import type { ETLDatabase } from '@infrastructure/database/database';
import { PgODSRepository } from '@infrastructure/repositories/ods.repo.pg';
import type { IODSRepository } from '@domain/repositories/ods.repo.interface';
import { PgIntegrationProfileRepository } from '@infrastructure/repositories/integration-profile.repo.pg';
import type { IIntegrationProfileRepository } from '@domain/repositories/integration-profile.repo.interface';
import { TemporalClientService } from '@infrastructure/temporal/temporal-client.service';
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
 * Create Database
 */
async function createDatabase(config: ServiceConfig, logger: BaseLogger): Promise<Kysely<ETLDatabase>> {
  const db = new Kysely<ETLDatabase>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({
        connectionString: config.db.pgConnectionString,
      }),
    }),
    plugins: [new CamelCasePlugin()],
  });

  try {
    // Test database connection
    await db.selectFrom('etl.integration_profiles').selectAll().limit(1).execute();
    logger.info('✅ Database connection successful');
    return db;
  } catch (error) {
    logger.error({ err: error }, '❌ Database connection failed');
    throw new Error('Database connection failed');
  }
}

/**
 * Create Authorization Service
 */
async function createAuthorizationService(config: ServiceConfig, logger: BaseLogger): Promise<IAuthorizationService> {
  if (!config.auth.enabled) {
    logger.info('⚠️  Authorization service disabled (AlwaysTrue)');
    return buildAlwaysTrueAuthorizationService();
  }

  try {
    const enforcerOptions = getDefaultPGEnforcerOptions();
    const enforcer = await buildEnforcer('pg', enforcerOptions);
    const authService = await buildCasbinAuthorizationService(enforcer);
    logger.info('✅ Authorization service enabled (Casbin)');
    return authService;
  } catch (error) {
    throw new Error(`Failed to build authorization service: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Create Event Publisher
 */
async function createEventPublisher(): Promise<IEventLogPublisher> {
  try {
    const config = getEventLogClientConfig();
    return await createEventLogPublisher(config);
  } catch (error) {
    throw new Error(`Failed to create event publisher: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Create Temporal Client
 */
async function createTemporalClient(config: ServiceConfig, logger: BaseLogger): Promise<TemporalClientService> {
  const temporalClient = new TemporalClientService(config, logger);

  try {
    await temporalClient.connect();
    logger.info('✅ Temporal client connected');
  } catch (error) {
    logger.error('❌ Failed to connect Temporal client:', error);
    // Continue without throwing - temporal connection is not critical for startup
  }

  return temporalClient;
}

/**
 * Create all services and compose them
 */
export async function createServiceLayers(config: ServiceConfig, logger: BaseLogger): Promise<ETLServiceDIContainer> {
  // Create all services in parallel where possible
  const [db, authorizationService, eventLogPublisher, temporalClient] = await Promise.all([
    createDatabase(config, logger),
    createAuthorizationService(config, logger),
    createEventPublisher(),
    createTemporalClient(config, logger),
  ]);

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
}
