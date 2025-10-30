import type { AttachmentServiceDIContainer } from '@domain/di-container.interface';
import type { IStorageClient } from '@domain/interfaces';
import type { AttachmentDatabase } from '@infrastructure/database/database';
import { AzureBlobStorageClient, MockStorageClient } from '@infrastructure/storage';
import type { IAuthorizationService } from '@intterra/authz';
import {
  buildAlwaysTrueAuthorizationService,
  buildCasbinAuthorizationService,
  buildEnforcer,
  getDefaultPGEnforcerOptions,
} from '@intterra/authz';
import { PgAttachmentLinkRepository } from '@src/infrastructure/repositories/attachment-link.repo.pg';
import { PgAttachmentRepository } from '@src/infrastructure/repositories/attachment.repo.pg';
import { FileValidationService } from '@src/infrastructure/services/validation/file-validator';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import { getEnvironment } from './config/environment';
import { AzureStorageUrlGenerator } from './services/url-generator/azure-storage-url-generator';

// Create and configure the DI container
export async function createAttachmentServiceContainer(): Promise<AttachmentServiceDIContainer> {
  const env = getEnvironment();

  // Create database connection with PostgreSQL
  const db = new Kysely<AttachmentDatabase>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({
        connectionString: env.pgConnectionString,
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

  // Create repositories
  const attachmentRepository = new PgAttachmentRepository(db);
  const attachmentLinkRepository = new PgAttachmentLinkRepository(db);

  // Create infrastructure services
  let storageClient: IStorageClient;
  if (env.azureStorageUseMock == true) {
    storageClient = new MockStorageClient();
    console.info('Using mock storage client');
  } else {
    storageClient = new AzureBlobStorageClient(
      env.azureStorageContainerName,
      env.azureStorageAccountName,
      env.azureStorageConnectionString,
    );
  }
  const fileValidationService = new FileValidationService();

  // Create authorization service
  let authorizationService: IAuthorizationService;
  if (env.casbinIgnoreAuthorization) {
    console.warn('[authz] CASBIN authorization is DISABLED (CASBIN_IGNORE_AUTHORIZATION=true)');
    authorizationService = buildAlwaysTrueAuthorizationService();
  } else {
    const enforcerSettings = getDefaultPGEnforcerOptions();
    const enforcer = await buildEnforcer('pg', enforcerSettings);
    authorizationService = await buildCasbinAuthorizationService(enforcer);
  }

  const urlGenerator = new AzureStorageUrlGenerator(
    attachmentRepository,
    storageClient,
    authorizationService,
  );

  // Return configured container
  return {
    authorizationService,
    fileValidationService,
    storageClient,
    db,
    attachmentRepository,
    attachmentLinkRepository,
    urlGenerator,
  };
}
