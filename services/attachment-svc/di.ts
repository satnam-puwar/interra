/* v8 ignore start */
import type { IAuthorizationService } from '@intterra/authz';
import {
  buildEnforcer,
  buildCasbinAuthorizationService,
  buildAlwaysTrueAuthorizationService,
  getDefaultPGEnforcerOptions,
} from '@intterra/authz';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';

import { getEnvironment } from './infrastructure/config/environment';
import type { AttachmentDatabase } from '@infrastructure/database/database';
import type {
  IAttachmentService,
  IAttachmentLinkService,
  IFileValidationService,
  IStorageClient,
} from '@domain/interfaces';

import { PgAttachmentRepository } from '@src/infrastructure/repositories/attachment.repo.pg';
import { PgAttachmentLinkRepository } from '@src/infrastructure/repositories/attachment-link.repo.pg';
import { AzureBlobStorageClient, MockStorageClient } from '@infrastructure/storage';
import { FileValidationService } from '@infrastructure/validation/file-validator';
import { AttachmentService } from '@app/services/attachment.service';
import { AttachmentLinkService } from '@app/services/attachment-link.service';

// Define the DI container interface
export interface AttachmentServiceDIContainer {
  authorizationService: IAuthorizationService;
  attachmentService: IAttachmentService;
  attachmentLinkService: IAttachmentLinkService;
  fileValidationService: IFileValidationService;
  storageClient: IStorageClient;
  db: Kysely<AttachmentDatabase>;
}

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
  const attachmentRepo = new PgAttachmentRepository(db);
  const attachmentLinkRepo = new PgAttachmentLinkRepository(db);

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

  // Create application services
  const attachmentService = new AttachmentService(
    attachmentRepo,
    attachmentLinkRepo,
    authorizationService,
    storageClient,
    fileValidationService,
  );

  const attachmentLinkService = new AttachmentLinkService(
    attachmentRepo,
    attachmentLinkRepo,
    authorizationService,
  );

  // Return configured container
  return {
    authorizationService,
    attachmentService,
    attachmentLinkService,
    fileValidationService,
    storageClient,
    db,
  };
}
