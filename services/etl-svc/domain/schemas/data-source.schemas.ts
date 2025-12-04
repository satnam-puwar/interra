/**
 * Data Source Configuration Schemas
 *
 * TypeBox schemas for different data source types and their configurations.
 * These schemas are used for validation and type inference across the application.
 */

import type { Static } from '@sinclair/typebox';
import { Type } from '@sinclair/typebox';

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
  host: Type.String({ minLength: 1 }),
  port: Type.Number({ minimum: 1, maximum: 65535 }),
  database: Type.String({ minLength: 1 }),
  username: Type.String({ minLength: 1 }),
  password: Type.String({ minLength: 1 }), // Securely stored via encryption
  schema: Type.Optional(Type.String()),
  ssl: Type.Optional(Type.Boolean()),
};

export const databaseConfigSchema = Type.Union([
  Type.Object({ ...databaseConfigBase, query: Type.String({ minLength: 1 }) }),
  Type.Object({ ...databaseConfigBase, storedProcedure: Type.String({ minLength: 1 }) }),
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
  username: Type.String({ minLength: 1 }),
  password: Type.Optional(Type.String()),
  privateKey: Type.Optional(Type.String()),
});

export type SftpCredentials = Static<typeof sftpCredentialsSchema>;

// S3 Credentials
export const s3CredentialsSchema = Type.Object({
  accessKeyId: Type.String({ minLength: 1 }),
  secretAccessKey: Type.String({ minLength: 1 }),
  region: Type.String({ minLength: 1 }),
});

export type S3Credentials = Static<typeof s3CredentialsSchema>;

// Azure Storage Credentials (supports multiple auth methods)
export const azureStorageCredentialsSchema = Type.Union([
  Type.Object({
    accountName: Type.String({ minLength: 1 }),
    accountKey: Type.String({ minLength: 1 }),
  }),
  Type.Object({
    accountName: Type.String({ minLength: 1 }),
    sasToken: Type.String({ minLength: 1 }),
  }),
  Type.Object({
    connectionString: Type.String({ minLength: 1 }),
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
  host: Type.String({ minLength: 1 }),
  port: Type.Number({ minimum: 1, maximum: 65535, default: 22 }),
  path: Type.String({ minLength: 1 }),
  fileNamingPattern: Type.String({ minLength: 1 }),
  credentials: sftpCredentialsSchema,
});

// S3 Location Config
const s3LocationConfigSchema = Type.Object({
  locationType: Type.Literal('s3'),
  bucket: Type.String({ minLength: 1 }),
  path: Type.String({ minLength: 1 }),
  fileNamingPattern: Type.String({ minLength: 1 }),
  credentials: s3CredentialsSchema,
});

// Azure Storage Location Config
const azureStorageLocationConfigSchema = Type.Object({
  locationType: Type.Literal('azure_storage'),
  container: Type.String({ minLength: 1 }),
  path: Type.String({ minLength: 1 }),
  fileNamingPattern: Type.String({ minLength: 1 }),
  credentials: azureStorageCredentialsSchema,
});

// Azure Blob Location Config (same structure as Azure Storage)
const azureBlobLocationConfigSchema = Type.Object({
  locationType: Type.Literal('azure_blob'),
  container: Type.String({ minLength: 1 }),
  path: Type.String({ minLength: 1 }),
  fileNamingPattern: Type.String({ minLength: 1 }),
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
