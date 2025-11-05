/* v8 ignore start */
import type { IAuthorizationService } from '@intterra/authz';
import type { BaseLogger } from 'pino';
import type { IEventService } from '@domain/interfaces/event-service';
import type { IEventTypeService } from '@domain/interfaces/event-type-service';
import type { IRetentionPolicyService } from '@domain/interfaces/retention-policy-service';
import type { IPIIAccessLogService } from '@domain/interfaces/pii-access-log-service';
import type { IPIIClassificationService } from '@domain/interfaces/pii-classification-service';
import type { IEventLogRepository } from '@domain/repositories/event-log.repo';
import type { IEventTypeRepository } from '@domain/repositories/event-type.repo';
import type { IRetentionPolicyRepository } from '@domain/repositories/retention-policy.repo';
import type { IPIIAccessLogRepository } from '@domain/repositories/pii-access-log.repo';
import type { IPIIClassificationRuleRepository } from '@domain/repositories/pii-classification-rule.repo';
import type { IEventLogProcessingRepository } from '@domain/repositories/event-log-processing.repo';
import type { EventLogAuthorizationClient } from '@infrastructure/authorization/authorization-client';
import type { EventLogDatabase } from '@infrastructure/database/database';

import { CreateLogMessageHandler } from './adapters/messaging/handlers/create-log.handler';
import {
  ServiceBusConsumer,
  type ServiceBusConsumerConfig,
} from './adapters/messaging/service-bus-consumer';
import { EventTypeService } from './app/services/event-type.service';
import { EventService } from './app/services/event.service';
import { RetentionPolicyService } from './app/services/retention-policy.service';
import { PIIAccessLogService } from './app/services/pii-access-log.service';
import { PIIClassificationService } from './app/services/pii-classification.service';
import { getDatabaseConfig, getServiceBusConfig, getSystemUserConfig } from './config/environment';
import { EventLogAuthorizationClient as AuthClient } from '@infrastructure/authorization/authorization-client';
import { KyselyEventLogRepository } from '@infrastructure/repositories/kysely-event-log.repo';
import { KyselyEventTypeRepository } from '@infrastructure/repositories/kysely-event-type.repo';
import { KyselyRetentionPolicyRepository } from '@infrastructure/repositories/kysely-retention-policy.repo';
import { KyselyPIIAccessLogRepository } from '@infrastructure/repositories/kysely-pii-access-log.repo';
import { KyselyPIIClassificationRuleRepository } from '@infrastructure/repositories/kysely-pii-classification-rule.repo';
import { KyselyEventLogProcessingRepository } from '@infrastructure/repositories/kysely-event-log-processing.repo';

import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';

import {
  addWatcherToEnforcer,
  buildAlwaysTrueAuthorizationService,
  buildCasbinAuthorizationService,
  buildEnforcer,
  buildRedisWatcher,
  getDefaultPGEnforcerOptions,
} from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';

// Define the DI container interface
export interface EventLogServiceDIContainer {
  database: Kysely<EventLogDatabase>;
  authorizationService: IAuthorizationService;
  authorizationClient: EventLogAuthorizationClient;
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
  serviceBusConsumer?: ServiceBusConsumer | undefined;
}

// Create and configure the DI container
export async function createEventLogServiceContainer(
  logger: BaseLogger,
): Promise<EventLogServiceDIContainer> {
  // Database setup
  const dbConfig = getDatabaseConfig();
  const db = new Kysely<EventLogDatabase>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({
        host: dbConfig.host,
        port: dbConfig.port,
        user: dbConfig.user,
        password: dbConfig.password,
        database: dbConfig.database,
        max: dbConfig.maxConnections,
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
  const ignoreAuthorization = (process.env.AUTHZ_IGNORE_AUTHORIZATION ?? 'true') === 'true';
  let authorizationService: IAuthorizationService;
  if (ignoreAuthorization) {
    logger.warn('[authz] CASBIN authorization is DISABLED (AUTHZ_IGNORE_AUTHORIZATION=true)');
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
        addWatcherToEnforcer(enforcer, watcher);
      } catch (err) {
        logger.warn('[authz] Redis watcher init failed; continuing without it.', err);
      }
    }
    authorizationService = await buildCasbinAuthorizationService(enforcer);
  }

  const systemUserConfig = getSystemUserConfig();
  const authorizationClient = new AuthClient(authorizationService);

  // Create repositories
  const eventLogRepository = new KyselyEventLogRepository(db);
  const eventTypeRepository = new KyselyEventTypeRepository(db);
  const retentionPolicyRepository = new KyselyRetentionPolicyRepository(db);
  const piiAccessLogRepository = new KyselyPIIAccessLogRepository(db);
  const piiClassificationRuleRepository = new KyselyPIIClassificationRuleRepository(
    db,
    new UUID(systemUserConfig.tenantId),
  );
  const eventLogProcessingRepository = new KyselyEventLogProcessingRepository(db);

  // Create services
  const eventService = new EventService(eventLogRepository, authorizationClient);
  const eventTypeService = new EventTypeService(eventTypeRepository, authorizationClient);
  const retentionPolicyService = new RetentionPolicyService(
    retentionPolicyRepository,
    authorizationClient,
  );
  const piiAccessLogService = new PIIAccessLogService(piiAccessLogRepository, authorizationClient);
  const piiClassificationService = new PIIClassificationService(
    piiClassificationRuleRepository,
    authorizationClient,
  );

  // Create Service Bus Consumer if configuration is provided
  let serviceBusConsumer: ServiceBusConsumer | undefined;
  const serviceBusConfig = getServiceBusConfig();

  if (serviceBusConfig) {
    try {
      const config: ServiceBusConsumerConfig = {
        connectionString: serviceBusConfig.connectionString!,
        topicName: serviceBusConfig.topicName,
        subscriptionName: serviceBusConfig.subscriptionName,
        maxConcurrentCalls: serviceBusConfig.maxConcurrentCalls,
        maxAutoLockRenewalDurationInMs: serviceBusConfig.maxAutoLockRenewalDurationMs,
        autoCreateEntities: serviceBusConfig.autoCreateEntities,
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

      serviceBusConsumer = new ServiceBusConsumer(
        config,
        messageHandler,
        eventLogProcessingRepository,
        systemUserConfig,
        logger,
      );

      logger.info('✅ ServiceBusConsumer configured');
    } catch (error) {
      logger.warn('⚠️ Failed to configure ServiceBusConsumer:', error);
      throw error;
    }
  } else {
    if (serviceBusConfig === undefined || serviceBusConfig === null) {
      logger.warn(
        '⚠️ ServiceBusConsumer not configured: AZURE_SERVICE_BUS_CONNECTION_STRING not provided',
      );
    }
  }

  return {
    database: db,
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
