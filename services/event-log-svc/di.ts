/* v8 ignore start */
import type {
  IDatabaseService,
  IEventLogAuthorizationClient,
  IEventService,
  IEventTypeService,
  IPIIAccessLogService,
  IPIIClassificationService,
  IRetentionPolicyService,
} from '@domain/interfaces';
import type { IEventLogProcessingRepository } from '@domain/repositories/event-log-processing.repo';
import type { IEventLogRepository } from '@domain/repositories/event-log.repo';
import type { IEventTypeRepository } from '@domain/repositories/event-type.repo';
import type { IPIIAccessLogRepository } from '@domain/repositories/pii-access-log.repo';
import type { IPIIClassificationRuleRepository } from '@domain/repositories/pii-classification-rule.repo';
import type { IRetentionPolicyRepository } from '@domain/repositories/retention-policy.repo';
import { EventLogAuthorizationClient as AuthClient } from '@infrastructure/authorization/authorization-client';
import type { EventLogDatabase } from '@infrastructure/database/database';
import { PgEventLogProcessingRepository } from '@infrastructure/repositories/event-log-processing.repo.pg';
import { PgEventLogRepository } from '@infrastructure/repositories/event-log.repo.pg';
import { PgEventTypeRepository } from '@infrastructure/repositories/event-type.repo.pg';
import { PgPIIAccessLogRepository } from '@infrastructure/repositories/pii-access-log.repo.pg';
import { PgPIIClassificationRuleRepository } from '@infrastructure/repositories/pii-classification-rule.repo.pg';
import { PgRetentionPolicyRepository } from '@infrastructure/repositories/retention-policy.repo.pg';
import { PgDatabaseService } from '@infrastructure/services/database/pg-database-service';
import type { IAuthorizationService } from '@intterra/authz';
import {
  addWatcherToEnforcer,
  buildAlwaysTrueAuthorizationService,
  buildCasbinAuthorizationService,
  buildEnforcer,
  buildRedisWatcher,
  getDefaultPGEnforcerOptions,
} from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import type { BaseLogger } from 'pino';
import { CreateLogMessageHandler } from './adapters/messaging/handlers/create-log.handler';
import { ServiceBusConsumer, type ServiceBusConsumerConfig } from './adapters/messaging/service-bus-consumer';
import type { IServiceBusConsumer } from './adapters/messaging/service-bus-consumer.interface';
import { EventTypeService } from './app/services/event-type.service';
import { EventService } from './app/services/event.service';
import { PIIAccessLogService } from './app/services/pii-access-log.service';
import { PIIClassificationService } from './app/services/pii-classification.service';
import { RetentionPolicyService } from './app/services/retention-policy.service';
import type { ServiceConfig } from './config/environment';

// Define the DI container interface
export interface EventLogServiceDIContainer {
  databaseService: IDatabaseService;
  authorizationService: IAuthorizationService;
  authorizationClient: IEventLogAuthorizationClient;
  eventLogRepository: IEventLogRepository;
  eventTypeRepository: IEventTypeRepository;
  retentionPolicyRepository: IRetentionPolicyRepository;
  piiAccessLogRepository: IPIIAccessLogRepository;
  piiClassificationRuleRepository: IPIIClassificationRuleRepository;
  eventLogProcessingRepository: IEventLogProcessingRepository;
  eventService: IEventService;
  eventTypeService: IEventTypeService;
  retentionPolicyService: IRetentionPolicyService;
  piiAccessLogService: IPIIAccessLogService;
  piiClassificationService: IPIIClassificationService;
  serviceBusConsumer?: IServiceBusConsumer | undefined;
}

/**
 * Create and configure a Service Bus Consumer with topic/subscription setup
 */
async function createServiceBusConsumer({
  serviceBusConfig,
  systemUserConfig,
  eventService,
  piiClassificationService,
  piiAccessLogService,
  eventLogProcessingRepository,
  logger,
}: {
  serviceBusConfig: ServiceConfig['serviceBus'];
  systemUserConfig: ServiceConfig['systemUser'];
  eventService: IEventService;
  piiClassificationService: IPIIClassificationService;
  piiAccessLogService: IPIIAccessLogService;
  eventLogProcessingRepository: IEventLogProcessingRepository;
  logger: BaseLogger;
}): Promise<IServiceBusConsumer | undefined> {
  // Return undefined if no connection string provided
  if (serviceBusConfig?.connectionString == null || serviceBusConfig.connectionString.length === 0) {
    logger.warn('⚠️ ServiceBusConsumer not configured: AZURE_SERVICE_BUS_CONNECTION_STRING not provided or empty');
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

    const messageHandler = new CreateLogMessageHandler(
      eventService,
      {
        systemUserId: new UUID(systemUserConfig.userId),
        systemTenantId: new UUID(systemUserConfig.tenantId),
      },
      piiClassificationService,
      piiAccessLogService,
    );

    const consumer = new ServiceBusConsumer(
      serviceBusClient,
      receiver,
      config,
      messageHandler,
      eventLogProcessingRepository,
      systemUserConfig,
      logger,
    );

    logger.info('✅ ServiceBusConsumer configured');
    return consumer;
  } catch (error) {
    logger.warn('⚠️ Failed to configure ServiceBusConsumer:', error);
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

// Create and configure the DI container
export async function createEventLogServiceContainer({
  logger,
  config,
}: {
  logger: BaseLogger;
  config: ServiceConfig;
}): Promise<EventLogServiceDIContainer> {
  // Database setup
  const { auth: authConfig, db: dbConfig, systemUser: systemUserConfig, serviceBus: serviceBusConfig } = config;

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

  // Authorization setup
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

  const authorizationClient = new AuthClient(authorizationService);

  // Create repositories
  const eventLogRepository = new PgEventLogRepository(db);
  const eventTypeRepository = new PgEventTypeRepository(db);
  const retentionPolicyRepository = new PgRetentionPolicyRepository(db);
  const piiAccessLogRepository = new PgPIIAccessLogRepository(db);
  const piiClassificationRuleRepository = new PgPIIClassificationRuleRepository(
    db,
    new UUID(systemUserConfig.tenantId),
  );
  const eventLogProcessingRepository = new PgEventLogProcessingRepository(db);

  // Create services
  const eventService = new EventService(eventLogRepository, authorizationClient);
  const eventTypeService = new EventTypeService(eventTypeRepository, authorizationClient);
  const retentionPolicyService = new RetentionPolicyService(retentionPolicyRepository, authorizationClient);
  const piiAccessLogService = new PIIAccessLogService(piiAccessLogRepository, authorizationClient);
  const piiClassificationService = new PIIClassificationService(piiClassificationRuleRepository, authorizationClient);
  const databaseService = new PgDatabaseService(db);

  // Create Service Bus Consumer if configuration is provided
  const serviceBusConsumer = await createServiceBusConsumer({
    serviceBusConfig,
    systemUserConfig,
    eventService,
    piiClassificationService,
    piiAccessLogService,
    eventLogProcessingRepository,
    logger,
  });

  return {
    databaseService,
    authorizationService,
    authorizationClient,
    eventLogRepository,
    eventTypeRepository,
    retentionPolicyRepository,
    piiAccessLogRepository,
    piiClassificationRuleRepository,
    eventLogProcessingRepository,
    eventService,
    eventTypeService,
    retentionPolicyService,
    piiAccessLogService,
    piiClassificationService,
    serviceBusConsumer,
  };
}
