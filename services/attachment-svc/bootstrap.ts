import type { IUrlGenerator } from '@domain/interfaces';
import type { AttachmentDatabase } from '@infrastructure/database/database';
import { AzureStorageUrlGenerator } from '@infrastructure/services/url-generator/azure-storage-url-generator';
import type { IAuthorizationService } from '@intterra/authz';
import {
  addWatcherToEnforcer,
  buildAlwaysTrueAuthorizationService,
  buildCasbinAuthorizationService,
  buildEnforcer,
  buildRedisWatcher,
  getDefaultPGEnforcerOptions,
} from '@intterra/authz';
import { createEventPublisherMiddleware, getEventLogClientConfig, type Ctx } from '@intterra/event-log';
import { Mediator, createLoggingMiddleware, createTimingMiddleware } from '@intterra/mediator';
import type { ServiceConfig } from '@src/config';
import { PgAttachmentLinkRepository } from '@src/infrastructure/repositories/attachment-link.repo.pg';
import { PgAttachmentRepository } from '@src/infrastructure/repositories/attachment.repo.pg';
import { FileValidationService } from '@src/infrastructure/services/validation/file-validator';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import type { BaseLogger } from 'pino';
import { runtimeUseCases, type Deps as UseCaseDeps, type UseCaseKey, type UseCaseMap } from './features/use-cases';
import { PgDatabaseService } from './infrastructure/services/database/pg-database-service';
import { createStorageClient } from './infrastructure/storage/factory';
import { AzureServiceBusMessagePublisher, type IMessagePublisher } from '@intterra/message-bus';

/** Concrete mediator type for this service. */
export type AttachmentServiceMediator = Mediator<Ctx, UseCaseKey, UseCaseMap>;

export type Deps = UseCaseDeps & { eventLogPublisher: IMessagePublisher };

/** Build and return the mediator instance for this service. */
export function buildMediator(deps: Deps): AttachmentServiceMediator {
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

export interface AttachmentServiceDIContainer extends Deps {
  urlGenerator: IUrlGenerator;
}

// Create and configure the DI container
export async function createAttachmentServiceContainer({
  config,
  logger,
}: {
  config: ServiceConfig;
  logger: BaseLogger;
}): Promise<AttachmentServiceDIContainer> {
  const { auth: authConfig, db: dbConfig, storage, server } = config;

  // Create database connection with PostgreSQL
  const db = new Kysely<AttachmentDatabase>({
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
    await db.selectFrom('attachment.attachments').selectAll().limit(1).execute();
    console.log('✅ Database connection successful');
  } catch (error) {
    console.error('❌ Database connection failed:', error);
    throw error;
  }

  // Create event publisher
  const eventPublisherConfig = getEventLogClientConfig();
  const eventLogPublisher = AzureServiceBusMessagePublisher.create(eventPublisherConfig);

  // Create repositories
  const attachmentRepository = new PgAttachmentRepository(db);
  const attachmentLinkRepository = new PgAttachmentLinkRepository(db);
  const dbService = new PgDatabaseService(db);

  // Create infrastructure services
  const storageClient = createStorageClient({ storage, server });
  const fileValidationService = new FileValidationService();

  // Create authorization service
  let authorizationService: IAuthorizationService;
  if (config.auth.casbinIgnoreAuthorization === true) {
    console.warn('[authz] CASBIN authorization is DISABLED (CASBIN_IGNORE_AUTHORIZATION=true)');
    authorizationService = buildAlwaysTrueAuthorizationService();
  } else {
    const enforcerSettings = getDefaultPGEnforcerOptions();
    const enforcer = await buildEnforcer('pg', enforcerSettings);
    authorizationService = await buildCasbinAuthorizationService(enforcer);

    // Setup Redis watcher if configured
    const redisUrlRaw = authConfig.casbinRedis;
    const redisUrl = typeof redisUrlRaw === 'string' ? redisUrlRaw.trim() : '';
    if (redisUrl !== '') {
      try {
        const watcher = await buildRedisWatcher(redisUrl);
        addWatcherToEnforcer(enforcer, watcher);
      } catch (err) {
        logger.warn(err, '[authz] Redis watcher init failed; continuing without it.');
      }
    }
  }

  const urlGenerator = new AzureStorageUrlGenerator(attachmentRepository, storageClient, authorizationService);

  // Return configured container
  return {
    authorizationService,
    fileValidationService,
    storageClient,
    attachmentRepository,
    attachmentLinkRepository,
    dbService,
    urlGenerator,
    eventLogPublisher,
  };
}
