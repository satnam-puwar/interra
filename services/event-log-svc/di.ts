/* v8 ignore start */
import type { IEventService } from './domain/interfaces/event-service';
import type { IEventTypeService } from './domain/interfaces/event-type-service';
import type { IEventLogRepository } from './domain/repositories/event-log.repo';
import type { IEventTypeRepository } from './domain/repositories/event-type.repo';
import type { EventLogAuthorizationClient } from './infrastructure/authorization/authorization-client';
import type { EventLogDatabase } from './infrastructure/database/database';
import type { IAuthorizationService } from '@intterra/authz';

import { EventService } from './app/services/event.service';
import { EventTypeService } from './app/services/event-type.service';
import { EventLogAuthorizationClient as AuthClient } from './infrastructure/authorization/authorization-client';
import { KyselyEventLogRepository } from './infrastructure/repositories/kysely-event-log.repo';
import { KyselyEventTypeRepository } from './infrastructure/repositories/kysely-event-type.repo';

import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';

import {
  buildEnforcer,
  buildCasbinAuthorizationService,
  buildAlwaysTrueAuthorizationService,
  getDefaultPGEnforcerOptions,
  buildRedisWatcher,
  addWatcherToEnforcer,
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
}

// Create and configure the DI container
export async function createEventLogServiceContainer(): Promise<EventLogServiceDIContainer> {
  // Database setup
  const db = new Kysely<EventLogDatabase>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({
        host: process.env.DB_HOST ?? 'localhost',
        port: parseInt(process.env.DB_PORT ?? '5432'),
        user: process.env.DB_USER ?? 'postgres',
        password: process.env.DB_PASSWORD ?? 'password',
        database: process.env.DB_NAME ?? 'event_log',
        max: parseInt(process.env.DB_POOL_MAX ?? '10'),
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

  return {
    database: db,
    authorizationService,
    authorizationClient,
    eventLogRepository,
    eventTypeRepository,
    eventService,
    eventTypeService,
  };
}
