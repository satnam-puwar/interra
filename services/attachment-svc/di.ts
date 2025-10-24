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

import { KyselyAttachmentRepository } from '@infrastructure/repositories/kysely-attachment.repo';
import { KyselyAttachmentLinkRepository } from '@infrastructure/repositories/kysely-attachment-link.repo';
import { AzureBlobStorageClient } from '@infrastructure/storage/azure-blob-storage';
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
  const attachmentRepo = new KyselyAttachmentRepository(db);
  const attachmentLinkRepo = new KyselyAttachmentLinkRepository(db);

  // Create infrastructure services
  const storageClient = new AzureBlobStorageClient();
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
