import type { ETLDatabase } from '@infrastructure/database/database';
import { PgWorkflowConfigRepository } from '@infrastructure/repositories/workflow-config.repo.pg';
import { PgIncidentWarehouseRepository } from '@infrastructure/repositories/incident-warehouse.repo.pg';
import { PgIntegrationProfileRepository } from '@infrastructure/repositories/integration-profile.repo.pg';
import { PgFieldMappingRepository } from '@infrastructure/repositories/field-mapping.repo.pg';
import { PgTransformationRepository } from '@infrastructure/repositories/transformation.repo.pg';
import { ServiceBusPublisher } from '@infrastructure/messaging/service-bus-publisher';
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
  authorizationService: IAuthorizationService;
  temporalClient: TemporalClientService;
  incidentPublisher?: ServiceBusPublisher<unknown> | undefined;
}

/**
 * Create Service Bus publishers for cross-service communication
 */
async function createServiceBusPublishers(
  config: ServiceConfig,
  logger: BaseLogger,
): Promise<{
  incidentPublisher?: ServiceBusPublisher<unknown> | undefined;
}> {
  const { serviceBus } = config;

  if (!serviceBus.connectionString || serviceBus.connectionString.length === 0) {
    logger.warn('⚠️ Service Bus not configured - publishers will not be available');
    return {};
  }

  try {
    // Dynamically import Azure Service Bus SDK
    const { ServiceBusClient } = await import('@azure/service-bus');

    // Create Service Bus client
    const client = new ServiceBusClient(serviceBus.connectionString);

    // Create publishers for each service
    const incidentPublisher = serviceBus.incidentsQueueOrTopic
      ? new ServiceBusPublisher(client, client.createSender(serviceBus.incidentsQueueOrTopic), {
          maxRetries: 3,
          retryDelayMs: 1000,
          maxRetryDelayMs: 30000,
        })
      : undefined;

    logger.info('✅ Service Bus publishers created', {
      incidentsQueue: serviceBus.incidentsQueueOrTopic,
    });

    return {
      incidentPublisher,
    };
  } catch (error) {
    logger.error('❌ Failed to create Service Bus publishers:', error);
    throw error;
  }
}

export async function createETLServiceContainer({
  config,
  logger,
}: {
  config: ServiceConfig;
  logger: BaseLogger;
}): Promise<ETLServiceDIContainer> {
  const { auth: authConfig, db: dbConfig } = config;

  // Create database connection
  const db = new Kysely<ETLDatabase>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({
        connectionString: dbConfig.pgConnectionString,
      }),
    }),
    plugins: [new CamelCasePlugin()],
  });

  // Test database connection
  try {
    await db.selectFrom('etl.workflow_configs').selectAll().limit(1).execute();
    logger.info('✅ Database connection successful');
  } catch (error) {
    logger.error({ err: error }, '❌ Database connection failed');
    if (error instanceof Error) {
      logger.error(`DB Error: ${error.message}`);
    }
    throw error;
  }

  // Create event publisher
  const eventPublisherConfig = getEventLogClientConfig();
  const eventLogPublisher = await createEventLogPublisher(eventPublisherConfig);

  // Create repositories
  const workflowConfigRepository = new PgWorkflowConfigRepository(db);
  const incidentWarehouseRepository = new PgIncidentWarehouseRepository(db);
  const integrationProfileRepository = new PgIntegrationProfileRepository(db);
  const fieldMappingRepository = new PgFieldMappingRepository(db);
  const transformationRepository = new PgTransformationRepository(db);

  // Create authorization service
  let authorizationService: IAuthorizationService;
  if (authConfig.enabled) {
    const enforcerOptions = getDefaultPGEnforcerOptions();
    const enforcer = await buildEnforcer('pg', enforcerOptions);
    authorizationService = await buildCasbinAuthorizationService(enforcer);
    logger.info('✅ Authorization service enabled (Casbin)');
  } else {
    authorizationService = buildAlwaysTrueAuthorizationService();
    logger.info('⚠️  Authorization service disabled (AlwaysTrue)');
  }

  // Create Service Bus publishers
  const { incidentPublisher } = await createServiceBusPublishers(config, logger);

  // Create Temporal client
  const temporalClient = new TemporalClientService(config, logger);
  try {
    await temporalClient.connect();
    logger.info('✅ Temporal client connected');
  } catch (error) {
    logger.error('❌ Failed to connect Temporal client:', error);
    // Don't fail startup - schedules can be created later
  }

  return {
    db,
    workflowConfigRepository,
    incidentWarehouseRepository,
    integrationProfileRepository,
    fieldMappingRepository,
    transformationRepository,
    authorizationService,
    eventLogPublisher,
    temporalClient,
    incidentPublisher,
  };
}

