import { ServiceBusConsumer, type ServiceBusConsumerConfig } from '@adapters/messaging/service-bus-consumer';
import type { IServiceBusConsumer } from '@domain/interfaces';
import type { IEventLogProcessingRepository } from '@domain/repositories/event-log-processing.repo';
import type { EventLogDatabase } from '@infrastructure/database/database';
import { PgEventLogProcessingRepository } from '@infrastructure/repositories/event-log-processing.repo.pg';
import { PIIClassifierService } from '@infrastructure/services/pii-classifier/pii-classifier.service';
import type { IAuthorizationService } from '@intterra/authz';
import {
  addWatcherToEnforcer,
  buildAlwaysTrueAuthorizationService,
  buildCasbinAuthorizationService,
  buildEnforcer,
  buildRedisWatcher,
  getDefaultPGEnforcerOptions,
} from '@intterra/authz';
import { createEventPublisherMiddleware, getEventLogClientConfig } from '@intterra/event-log';
import { Mediator, createLoggingMiddleware, createTimingMiddleware } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { ServiceConfig } from '@src/config/environment';
import { PgEventLogRepository } from '@src/infrastructure/repositories/event-log.repo.pg';
import { PgEventTypeRepository } from '@src/infrastructure/repositories/event-type.repo.pg';
import { PgPIIAccessLogRepository } from '@src/infrastructure/repositories/pii-access-log.repo.pg';
import { PgPIIClassificationRuleRepository } from '@src/infrastructure/repositories/pii-classification-rule.repo.pg';
import { PgRetentionPolicyRepository } from '@src/infrastructure/repositories/retention-policy.repo.pg';
import { PgDatabaseService } from '@src/infrastructure/services/database/pg-database-service';
import { PiiHandlerService } from '@src/infrastructure/services/pii-handler/pii-handler.service';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import type { BaseLogger } from 'pino';
import {
  runtimeUseCases,
  type Ctx,
  type Deps as UseCaseDeps,
  type UseCaseKey,
  type UseCaseMap,
} from './features/use-cases';
import { AzureServiceBusMessagePublisher, type IMessagePublisher } from '@intterra/message-bus';

/** Concrete mediator type for this service. */
export type EventLogServiceMediator = Mediator<Ctx, UseCaseKey, UseCaseMap>;

// Define the complete DI container type
export type EventLogServiceDIContainer = UseCaseDeps & {
  eventLogPublisher: IMessagePublisher;
  mediator: EventLogServiceMediator;
};

/** Build and return the mediator instance for this service. */
export function buildMediator(deps: EventLogServiceDIContainer): EventLogServiceMediator {
  const { mediator } = deps;
  return mediator;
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
    logger.info('Database connection successful');
  } catch (error) {
    logger.error(error, 'Database connection failed');
    throw error;
  }

  // Create event publisher
  const eventPublisherConfig = getEventLogClientConfig();
  const eventLogPublisher = AzureServiceBusMessagePublisher.create(eventPublisherConfig);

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
        logger.warn(err, '[authz] Redis watcher init failed; continuing without it.');
      }
    }
  }

  // Create repositories
  const eventLogRepository = new PgEventLogRepository(db);
  const eventTypeRepository = new PgEventTypeRepository(db);
  const retentionPolicyRepository = new PgRetentionPolicyRepository(db);
  const piiAccessLogRepository = new PgPIIAccessLogRepository(db);
  const eventLogProcessingRepository = new PgEventLogProcessingRepository(db);
  const piiClassificationRuleRepository = new PgPIIClassificationRuleRepository(
    db,
    new UUID(config.systemUser.tenantId),
  );

  // Create infrastructure services
  const piiHandler = new PiiHandlerService(piiAccessLogRepository);
  const dbService = new PgDatabaseService(db);
  const piiClassifier = new PIIClassifierService(piiClassificationRuleRepository, authorizationService);

  // Create Mediator
  const useCases = runtimeUseCases({
    authorizationService,
    dbService,
    eventLogRepository,
    eventTypeRepository,
    piiAccessLogRepository,
    piiClassificationRuleRepository,
    piiClassifier,
    piiHandler,
    retentionPolicyRepository,
  });

  const mediator = new Mediator<Ctx, UseCaseKey, UseCaseMap>({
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

  // Create Service Bus Consumer if configuration is provided
  const serviceBusConsumer = await createServiceBusConsumer({
    serviceBusConfig: config.serviceBus,
    systemUserConfig: config.systemUser,
    mediator,
    eventLogProcessingRepository,
    logger,
  });

  // Build dependencies
  return {
    authorizationService,
    dbService,
    eventLogPublisher,
    eventLogRepository,
    eventTypeRepository,
    piiAccessLogRepository,
    piiClassificationRuleRepository,
    piiClassifier,
    piiHandler,
    retentionPolicyRepository,
    serviceBusConsumer,
    mediator,
  };
}

/**
 * Create and configure a Service Bus Consumer with topic/subscription setup
 */
async function createServiceBusConsumer({
  serviceBusConfig,
  systemUserConfig,
  mediator,
  eventLogProcessingRepository,
  logger,
}: {
  serviceBusConfig: ServiceConfig['serviceBus'];
  systemUserConfig: ServiceConfig['systemUser'];
  mediator: EventLogServiceMediator;
  eventLogProcessingRepository: IEventLogProcessingRepository;
  logger: BaseLogger;
}): Promise<IServiceBusConsumer | undefined> {
  // Return undefined if no connection string provided
  if (serviceBusConfig?.connectionString == null || serviceBusConfig.connectionString.length === 0) {
    logger.warn('ServiceBusConsumer not configured: AZURE_SERVICE_BUS_CONNECTION_STRING not provided or empty');
    return undefined;
  }

  try {
    // Import Azure Service Bus clients dynamically
    // eslint-disable-next-line @typescript-eslint/naming-convention
    const { ServiceBusClient, ServiceBusAdministrationClient } = await import('@azure/service-bus');

    // Create Service Bus clients
    const serviceBusClient = new ServiceBusClient(serviceBusConfig.connectionString);
    const adminClient = new ServiceBusAdministrationClient(serviceBusConfig.connectionString);

    // Ensure topic and subscription exist if auto-create is enabled
    if (serviceBusConfig.autoCreateEntities === true) {
      await ensureTopicExists(adminClient, serviceBusConfig.topicName, logger);
      await ensureSubscriptionExists(
        adminClient,
        serviceBusConfig.topicName,
        serviceBusConfig.subscriptionName,
        logger,
      );
    }

    // Create receiver
    const receiver = serviceBusClient.createReceiver(serviceBusConfig.topicName, serviceBusConfig.subscriptionName, {
      receiveMode: 'peekLock',
      maxAutoLockRenewalDurationInMs: serviceBusConfig.maxAutoLockRenewalDurationMs ?? 30000,
    });

    const config: ServiceBusConsumerConfig = {
      topicName: serviceBusConfig.topicName,
      subscriptionName: serviceBusConfig.subscriptionName,
      maxConcurrentCalls: serviceBusConfig.maxConcurrentCalls,
    };

    const consumer = new ServiceBusConsumer(
      serviceBusClient,
      receiver,
      config,
      mediator,
      eventLogProcessingRepository,
      systemUserConfig,
      logger,
    );

    logger.info('ServiceBusConsumer configured');
    return consumer;
  } catch (error) {
    logger.warn(error, 'Failed to configure ServiceBusConsumer');
    throw error;
  }
}

/**
 * Ensure Service Bus topic exists, creating it if necessary
 */
async function ensureTopicExists(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminClient: any,
  topicName: string,
  logger: BaseLogger,
): Promise<void> {
  const topicExists = await adminClient.topicExists(topicName);
  if (topicExists !== true) {
    logger.info({
      topicName,
      event: 'creating_service_bus_topic',
    });

    await adminClient.createTopic(topicName, {
      enablePartitioning: false,
      maxSizeInMegabytes: 5120, // 5GB default
      defaultMessageTimeToLive: 'P14D', // 14 days
    });

    logger.info({
      topicName,
      event: 'service_bus_topic_created',
    });
  }
}

/**
 * Ensure Service Bus subscription exists, creating it if necessary
 */
async function ensureSubscriptionExists(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  adminClient: any,
  topicName: string,
  subscriptionName: string,
  logger: BaseLogger,
): Promise<void> {
  const subscriptionExists = await adminClient.subscriptionExists(topicName, subscriptionName);

  if (subscriptionExists !== true) {
    logger.info({
      topicName,
      subscriptionName,
      event: 'creating_service_bus_subscription',
    });

    await adminClient.createSubscription(topicName, subscriptionName, {
      lockDuration: 'PT30S', // 30 seconds
      maxDeliveryCount: 10,
      deadLetteringOnMessageExpiration: true,
      defaultMessageTimeToLive: 'P14D', // 14 days
    });

    logger.info({
      topicName,
      subscriptionName,
      event: 'service_bus_subscription_created',
    });
  }
}
