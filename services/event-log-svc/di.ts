/* v8 ignore start */
import type { IAuthorizationService } from '@intterra/authz';
import type { BaseLogger } from 'pino';
import type { IEventService } from './domain/interfaces/event-service';
import type { IEventTypeService } from './domain/interfaces/event-type-service';
import type { IEventLogRepository } from './domain/repositories/event-log.repo';
import type { IEventTypeRepository } from './domain/repositories/event-type.repo';
import type { EventLogAuthorizationClient } from './infrastructure/authorization/authorization-client';
import type { EventLogDatabase } from './infrastructure/database/database';

import { CreateLogMessageHandler } from './adapters/messaging/handlers/create-log.handler';
import {
  ServiceBusConsumer,
  type ServiceBusConsumerConfig,
} from './adapters/messaging/service-bus-consumer';
import { EventTypeService } from './app/services/event-type.service';
import { EventService } from './app/services/event.service';
import { getDatabaseConfig, getServiceBusConfig } from './config/environment';
import { EventLogAuthorizationClient as AuthClient } from './infrastructure/authorization/authorization-client';
import { KyselyEventLogRepository } from './infrastructure/repositories/kysely-event-log.repo';
import { KyselyEventTypeRepository } from './infrastructure/repositories/kysely-event-type.repo';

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

// Define the DI container interface
export interface EventLogServiceDIContainer {
  database: Kysely<EventLogDatabase>;
  authorizationService: IAuthorizationService;
  authorizationClient: EventLogAuthorizationClient;
  eventLogRepository: IEventLogRepository;
  eventTypeRepository: IEventTypeRepository;
  eventService: IEventService;
  eventTypeService: IEventTypeService;
  serviceBusConsumer?: ServiceBusConsumer | undefined;
}

// Create and configure the DI container
export async function createEventLogServiceContainer(
  logger?: BaseLogger,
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
    console.log('✅ Database connection successful');
  } catch (error) {
    console.error('❌ Database connection failed:', error);
    throw error;
  }

  // Authorization setup
  const ignoreAuthorization = (process.env.AUTHZ_IGNORE_AUTHORIZATION ?? 'true') === 'true';
  let authorizationService: IAuthorizationService;
  if (ignoreAuthorization) {
    console.warn('[authz] CASBIN authorization is DISABLED (AUTHZ_IGNORE_AUTHORIZATION=true)');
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
        console.warn('[authz] Redis watcher init failed; continuing without it.', err);
      }
    }
    authorizationService = await buildCasbinAuthorizationService(enforcer);
  }

  const authorizationClient = new AuthClient(authorizationService);

  // Create repositories
  const eventLogRepository = new KyselyEventLogRepository(db);
  const eventTypeRepository = new KyselyEventTypeRepository(db);

  // Create services
  const eventService = new EventService(eventLogRepository, authorizationClient);
  const eventTypeService = new EventTypeService(eventTypeRepository, authorizationClient);

  // Create Service Bus Consumer if configuration is provided
  let serviceBusConsumer: ServiceBusConsumer | undefined;
  const serviceBusConfig = getServiceBusConfig();

  if (serviceBusConfig && logger) {
    try {
      const config: ServiceBusConsumerConfig = {
        connectionString: serviceBusConfig.connectionString!,
        topicName: serviceBusConfig.topicName,
        subscriptionName: serviceBusConfig.subscriptionName,
        maxConcurrentCalls: serviceBusConfig.maxConcurrentCalls,
        maxAutoLockRenewalDurationInMs: serviceBusConfig.maxAutoLockRenewalDurationMs,
        autoCreateEntities: serviceBusConfig.autoCreateEntities,
      };

      const messageHandler = new CreateLogMessageHandler(eventService);
      serviceBusConsumer = new ServiceBusConsumer(config, messageHandler, logger);

      console.log('✅ ServiceBusConsumer configured');
    } catch (error) {
      console.warn('⚠️ Failed to configure ServiceBusConsumer:', error);
    }
  } else {
    if (!serviceBusConfig) {
      console.warn(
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
    eventService,
    eventTypeService,
    serviceBusConsumer,
  };
}
