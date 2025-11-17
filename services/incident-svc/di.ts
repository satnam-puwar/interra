/* v8 ignore start */
// Import necessary types and services

import type { IncidentDatabase } from '@infrastructure/database/database';
import {
  PgCommandTeamRepo,
  PgIncidentTypeRepo,
  PgIncidentStatusRepo,
  PgAgencyRepo,
  PgCauseOfFireRepo,
  PgCountyRepo,
  PgIncidentRepo,
  PgPerimeterRepo,
  PgWildfireMetadataRepo,
  PgResourceUrlRepo,
} from '@infrastructure/repositories';
import {
  CommandTeamService,
  IncidentTypeService,
  IncidentStatusService,
  AgencyService,
  CauseOfFireService,
  CountyService,
  IncidentService,
} from '@app/services';
import type {
  ICommandTeamRepository,
  ICommandTeamService,
  IIncidentTypeRepository,
  IIncidentTypeService,
  IIncidentStatusRepository,
  IIncidentStatusService,
  IAgencyRepository,
  IAgencyService,
  ICauseOfFireRepository,
  ICauseOfFireService,
  ICountyRepository,
  ICountyService,
  IIncidentRepository,
  IIncidentService,
  IPerimeterRepository,
  IWildfireMetadataRepository,
  IResourceUrlRepository,
  IIncidentPublisher,
} from '@domain/interfaces';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import {
  buildEnforcer,
  buildCasbinAuthorizationService,
  buildAlwaysTrueAuthorizationService,
  buildCasbinAuthorizationManagementService,
  getDefaultPGEnforcerOptions,
  buildRedisWatcher,
  addWatcherToEnforcer,
  buildNoOptAuthorizationManagementService,
} from '@intterra/authz';
import type { IAuthorizationManagementService, IAuthorizationService } from '@intterra/authz';
import { createEventLogPublisher, getEventLogClientConfig, type IEventLogPublisher } from '@intterra/event-log';
import { createIncidentPublisher } from '@infrastructure/publishers/incident-publisher.factory';

// Define the DI container interface
// This interface specifies the services that will be available in the DI container.
export interface IncidentServiceDIContainer {
  authorizationService: IAuthorizationService;
  authorizationManagementService: IAuthorizationManagementService;
  commandTeamRepository: ICommandTeamRepository;
  commandTeamService: ICommandTeamService;
  incidentTypeRepository: IIncidentTypeRepository;
  incidentTypeService: IIncidentTypeService;
  incidentStatusRepository: IIncidentStatusRepository;
  incidentStatusService: IIncidentStatusService;
  agencyRepository: IAgencyRepository;
  agencyService: IAgencyService;
  causeOfFireRepository: ICauseOfFireRepository;
  causeOfFireService: ICauseOfFireService;
  countyRepository: ICountyRepository;
  countyService: ICountyService;
  incidentRepository: IIncidentRepository;
  incidentService: IIncidentService;
  perimeterRepository: IPerimeterRepository;
  wildfireMetadataRepository: IWildfireMetadataRepository;
  resourceUrlRepository: IResourceUrlRepository;
  eventPublisher: IEventLogPublisher;
  incidentPublisher: IIncidentPublisher | null;
}

// Create and configure the DI container
// This function initializes the DI container by setting up the database connection,
// creating repositories, and initializing services.
export async function createIncidentServiceContainer(): Promise<IncidentServiceDIContainer> {
  // Run migrations first (optional - you can also run them separately)
  // if (process.env.AUTO-MIGRATE === 'true') {
  //   console.log('🔄 Auto-migration enabled, running migrations...');
  //   await runMigrations();
  // }

  // Create database connection with PostgreSQL
  // Configure Kysely with PostgreSQL dialect and plugins for snake_case to camelCase conversion.

  const connectionString = process.env.PG_CONNECTION_STRING;
  if (connectionString == null || connectionString.trim() === '') {
    throw new Error('PG_CONNECTION_STRING environment variable must be set and non-empty');
  }

  const db = new Kysely<IncidentDatabase>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({
        connectionString,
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

  // Create repositories
  const commandTeamRepository = new PgCommandTeamRepo(db);
  const incidentTypeRepository = new PgIncidentTypeRepo(db);
  const incidentStatusRepository = new PgIncidentStatusRepo(db);
  const agencyRepository = new PgAgencyRepo(db);
  const causeOfFireRepository = new PgCauseOfFireRepo(db);
  const countyRepository = new PgCountyRepo(db);
  const incidentRepository = new PgIncidentRepo(db);
  const perimeterRepository = new PgPerimeterRepo(db);
  const wildfireMetadataRepository = new PgWildfireMetadataRepo(db);
  const resourceUrlRepository = new PgResourceUrlRepo(db);

  // Create services

  const ignoreAuthorization = (process.env.CASBIN_IGNORE_AUTHORIZATION ?? 'true') === 'true';

  let authorizationService: IAuthorizationService;
  let authorizationManagementService: IAuthorizationManagementService;
  if (ignoreAuthorization) {
    console.warn('[authz] CASBIN authorization is DISABLED (CASBIN_IGNORE_AUTHORIZATION=true)');
    authorizationService = buildAlwaysTrueAuthorizationService();
    authorizationManagementService = buildNoOptAuthorizationManagementService();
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
    authorizationManagementService = await buildCasbinAuthorizationManagementService(enforcer);
  }

  // Initialize application services
  const commandTeamService = new CommandTeamService(authorizationService, commandTeamRepository);
  const incidentTypeService = new IncidentTypeService(authorizationService, incidentTypeRepository);
  const incidentStatusService = new IncidentStatusService(authorizationService, incidentStatusRepository);
  const agencyService = new AgencyService(authorizationService, agencyRepository);
  const causeOfFireService = new CauseOfFireService(authorizationService, causeOfFireRepository);
  const countyService = new CountyService(authorizationService, countyRepository);
  // Initialize incident publisher for public incidents
  const incidentPublisher = await createIncidentPublisher();

  const incidentService = new IncidentService(
    authorizationService,
    incidentRepository,
    incidentStatusRepository,
    incidentTypeRepository,
    countyRepository,
    agencyRepository,
    commandTeamRepository,
    perimeterRepository,
    wildfireMetadataRepository,
    resourceUrlRepository,
    incidentPublisher,
  );

  const eventPublisherConfig = getEventLogClientConfig();
  const eventPublisher = await createEventLogPublisher(eventPublisherConfig);

  return {
    authorizationService,
    authorizationManagementService,
    commandTeamRepository,
    commandTeamService,
    incidentTypeRepository,
    incidentTypeService,
    incidentStatusRepository,
    incidentStatusService,
    agencyRepository,
    agencyService,
    causeOfFireRepository,
    causeOfFireService,
    countyRepository,
    countyService,
    incidentRepository,
    incidentService,
    perimeterRepository,
    wildfireMetadataRepository,
    resourceUrlRepository,
    eventPublisher,
    incidentPublisher,
  };
}
