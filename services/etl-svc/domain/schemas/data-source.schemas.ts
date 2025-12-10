/**
 * Data Source Configuration Schemas
 *
 * TypeBox schemas for different data source types and their configurations.
 * These schemas are used for validation and type inference across the application.
 */

import type { Static } from '@sinclair/typebox';
import { Type } from '@sinclair/typebox';

// ===== Helper for Non-Empty Trimmed Strings =====
// Pattern requires at least one non-whitespace character
const nonEmptyString = (options?: { format?: string }): ReturnType<typeof Type.String> =>
  Type.String({
    minLength: 1,
    pattern: '^(?!\\s*$).+', // Must contain at least one non-whitespace character
    ...options,
  });

// ===== Data Source Type Enum =====

export const dataSourceTypeSchema = Type.Union([
  Type.Literal('database'),
  Type.Literal('web_service'),
  Type.Literal('esri_service'),
  Type.Literal('file_location'),
]);

export type DataSourceType = Static<typeof dataSourceTypeSchema>;

// ===== Database Configuration Schema =====
// Either 'query' OR 'storedProcedure' MUST be provided (enforced by union type)

const databaseConfigBase = {
  dbType: Type.Union([
    Type.Literal('postgresql'),
    Type.Literal('mysql'),
    Type.Literal('mssql'),
    Type.Literal('oracle'),
  ]),
  host: nonEmptyString(),
  port: Type.Number({ minimum: 1, maximum: 65535 }),
  database: nonEmptyString(),
  username: nonEmptyString(),
  password: nonEmptyString(), // Securely stored via encryption
  schema: Type.Optional(Type.String()),
  ssl: Type.Optional(Type.Boolean()),
};

export const databaseConfigSchema = Type.Union([
  Type.Object({ ...databaseConfigBase, query: nonEmptyString() }),
  Type.Object({ ...databaseConfigBase, storedProcedure: nonEmptyString() }),
]);

export type DatabaseConfig = Static<typeof databaseConfigSchema>;

// ===== Web Service Configuration Schema =====

export const webServiceCredentialsSchema = Type.Object({
  username: Type.Optional(Type.String()),
  password: Type.Optional(Type.String()),
  token: Type.Optional(Type.String()),
  apiKey: Type.Optional(Type.String()),
  apiKeyHeader: Type.Optional(Type.String()),
});

export type WebServiceCredentials = Static<typeof webServiceCredentialsSchema>;

export const webServiceConfigSchema = Type.Object({
  endpointUrl: Type.String({ format: 'uri' }),
  serviceType: Type.Union([Type.Literal('soap'), Type.Literal('rest')]),
  authMethod: Type.Union([Type.Literal('none'), Type.Literal('basic'), Type.Literal('bearer'), Type.Literal('apiKey')]),
  credentials: Type.Optional(webServiceCredentialsSchema),
  queryParams: Type.Optional(Type.Record(Type.String(), Type.String())),
  requestBody: Type.Optional(Type.String()),
  timeout: Type.Optional(Type.Number({ minimum: 1000 })),
});

export type WebServiceConfig = Static<typeof webServiceConfigSchema>;

// ===== ESRI Service Configuration Schema =====

export const esriCredentialsSchema = Type.Object({
  username: Type.Optional(Type.String()),
  password: Type.Optional(Type.String()),
  clientId: Type.Optional(Type.String()),
  clientSecret: Type.Optional(Type.String()),
  token: Type.Optional(Type.String()),
  tokenUrl: Type.Optional(Type.String({ format: 'uri' })),
});

export type ESRICredentials = Static<typeof esriCredentialsSchema>;

export const esriPagingConfigSchema = Type.Object({
  pageSize: Type.Number({ minimum: 1, maximum: 2000, default: 1000 }),
  maxPages: Type.Optional(Type.Number({ minimum: 1 })),
});

export type ESRIPagingConfig = Static<typeof esriPagingConfigSchema>;

export const esriConfigSchema = Type.Object({
  serviceUrl: Type.String({ format: 'uri' }),
  layerId: Type.Optional(Type.Number({ minimum: 0 })),
  whereClause: Type.Optional(Type.String()),
  outFields: Type.Optional(Type.Array(Type.String())),
  spatialReference: Type.Optional(Type.Number()),
  credentials: Type.Optional(esriCredentialsSchema),
  pagingConfig: Type.Optional(esriPagingConfigSchema),
});

export type ESRIConfig = Static<typeof esriConfigSchema>;

// ===== File Location Configuration Schema =====

// SFTP Credentials
export const sftpCredentialsSchema = Type.Object({
  username: nonEmptyString(),
  password: Type.Optional(Type.String()),
  privateKey: Type.Optional(Type.String()),
});

export type SftpCredentials = Static<typeof sftpCredentialsSchema>;

// S3 Credentials
export const s3CredentialsSchema = Type.Object({
  accessKeyId: nonEmptyString(),
  secretAccessKey: nonEmptyString(),
  region: nonEmptyString(),
});

export type S3Credentials = Static<typeof s3CredentialsSchema>;

// Azure Storage Credentials (supports multiple auth methods)
export const azureStorageCredentialsSchema = Type.Union([
  Type.Object({
    accountName: nonEmptyString(),
    accountKey: nonEmptyString(),
  }),
  Type.Object({
    accountName: nonEmptyString(),
    sasToken: nonEmptyString(),
  }),
  Type.Object({
    connectionString: nonEmptyString(),
  }),
]);

export type AzureStorageCredentials = Static<typeof azureStorageCredentialsSchema>;

// File Location Credentials Union
export const fileLocationCredentialsSchema = Type.Union([
  sftpCredentialsSchema,
  s3CredentialsSchema,
  azureStorageCredentialsSchema,
]);

export type FileLocationCredentials = Static<typeof fileLocationCredentialsSchema>;

// SFTP Location Config
const sftpLocationConfigSchema = Type.Object({
  locationType: Type.Literal('sftp'),
  host: nonEmptyString(),
  port: Type.Number({ minimum: 1, maximum: 65535, default: 22 }),
  path: nonEmptyString(),
  fileNamingPattern: nonEmptyString(),
  credentials: sftpCredentialsSchema,
});

// S3 Location Config
const s3LocationConfigSchema = Type.Object({
  locationType: Type.Literal('s3'),
  bucket: nonEmptyString(),
  path: nonEmptyString(),
  fileNamingPattern: nonEmptyString(),
  credentials: s3CredentialsSchema,
});

// Azure Storage Location Config
const azureStorageLocationConfigSchema = Type.Object({
  locationType: Type.Literal('azure_storage'),
  container: nonEmptyString(),
  path: nonEmptyString(),
  fileNamingPattern: nonEmptyString(),
  credentials: azureStorageCredentialsSchema,
});

// Azure Blob Location Config (same structure as Azure Storage)
const azureBlobLocationConfigSchema = Type.Object({
  locationType: Type.Literal('azure_blob'),
  container: nonEmptyString(),
  path: nonEmptyString(),
  fileNamingPattern: nonEmptyString(),
  credentials: azureStorageCredentialsSchema,
});

// Union of all file location configs (discriminated by locationType)
export const fileLocationConfigSchema = Type.Union([
  sftpLocationConfigSchema,
  s3LocationConfigSchema,
  azureStorageLocationConfigSchema,
  azureBlobLocationConfigSchema,
]);

export type FileLocationConfig = Static<typeof fileLocationConfigSchema>;
