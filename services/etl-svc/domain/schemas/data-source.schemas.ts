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
// Either 'query' OR 'storedProcedure' MUST be provided (enforced via union types)

const databaseConfigBaseSchema = Type.Object({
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
});

// Schema variant with SQL query
const databaseConfigWithQuerySchema = Type.Composite([
  databaseConfigBaseSchema,
  Type.Object({
    query: Type.String({ minLength: 1 }),
    storedProcedure: Type.Optional(Type.Union([Type.String({ minLength: 1 }), Type.Literal('')])),
  }),
]);

// Schema variant with stored procedure
const databaseConfigWithStoredProcedureSchema = Type.Composite([
  databaseConfigBaseSchema,
  Type.Object({
    query: Type.Optional(Type.Union([Type.String({ minLength: 1 }), Type.Literal('')])),
    storedProcedure: Type.String({ minLength: 1 }),
  }),
]);

// Union of both variants - at least one must be provided
// Note: Validation that either query OR storedProcedure is present happens in the entity layer
export const databaseConfigSchema = Type.Union([
  databaseConfigWithQuerySchema,
  databaseConfigWithStoredProcedureSchema,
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

export const fileLocationCredentialsSchema = Type.Object({
  // SFTP
  username: Type.Optional(Type.String()),
  password: Type.Optional(Type.String()),
  privateKey: Type.Optional(Type.String()),
  // S3
  accessKeyId: Type.Optional(Type.String()),
  secretAccessKey: Type.Optional(Type.String()),
  region: Type.Optional(Type.String()),
  // Azure Storage
  accountName: Type.Optional(Type.String()),
  accountKey: Type.Optional(Type.String()),
  sasToken: Type.Optional(Type.String()),
  connectionString: Type.Optional(Type.String()),
});

export type FileLocationCredentials = Static<typeof fileLocationCredentialsSchema>;

export const fileLocationConfigSchema = Type.Object({
  locationType: Type.Union([
    Type.Literal('sftp'),
    Type.Literal('s3'),
    Type.Literal('azure_storage'),
    Type.Literal('azure_blob'),
  ]),
  host: Type.Optional(Type.String()), // Required for SFTP
  port: Type.Optional(Type.Number({ minimum: 1, maximum: 65535 })), // Required for SFTP
  path: Type.String({ minLength: 1 }), // File path or directory
  bucket: Type.Optional(Type.String()), // Required for S3
  container: Type.Optional(Type.String()), // Required for Azure Storage
  fileNamingPattern: Type.String({ minLength: 1 }), // File naming pattern/convention (REQUIRED) - e.g., '*.csv', 'data_*.json'
  fileNamingPattern: Type.Optional(Type.String()), // Deprecated - use fileNamingPattern instead
  credentials: Type.Optional(fileLocationCredentialsSchema), // Securely stored via encryption
});

export type FileLocationConfig = Static<typeof fileLocationConfigSchema>;

// ===== Response Schemas (More Lenient for Serialization) =====
// These schemas are used in API responses to handle incomplete or legacy data
// while the above schemas remain strict for validation during creation/updates

export const databaseConfigResponseSchema = Type.Object({
  dbType: Type.Optional(
    Type.Union([Type.Literal('postgresql'), Type.Literal('mysql'), Type.Literal('mssql'), Type.Literal('oracle')]),
  ),
  host: Type.Optional(Type.String()),
  port: Type.Optional(Type.Number()),
  database: Type.Optional(Type.String()),
  username: Type.Optional(Type.String()),
  password: Type.Optional(Type.String()),
  query: Type.Optional(Type.String()),
  storedProcedure: Type.Optional(Type.String()),
  schema: Type.Optional(Type.String()),
  ssl: Type.Optional(Type.Boolean()),
});

export const webServiceConfigResponseSchema = Type.Object({
  endpointUrl: Type.Optional(Type.String()),
  serviceType: Type.Optional(Type.Union([Type.Literal('soap'), Type.Literal('rest')])),
  authMethod: Type.Optional(
    Type.Union([Type.Literal('none'), Type.Literal('basic'), Type.Literal('bearer'), Type.Literal('apiKey')]),
  ),
  credentials: Type.Optional(webServiceCredentialsSchema),
  queryParams: Type.Optional(Type.Record(Type.String(), Type.String())),
  requestBody: Type.Optional(Type.String()),
  timeout: Type.Optional(Type.Number()),
});

export const esriConfigResponseSchema = Type.Object({
  serviceUrl: Type.Optional(Type.String()),
  layerId: Type.Optional(Type.Number()),
  whereClause: Type.Optional(Type.String()),
  outFields: Type.Optional(Type.Array(Type.String())),
  spatialReference: Type.Optional(Type.Number()),
  credentials: Type.Optional(esriCredentialsSchema),
  pagingConfig: Type.Optional(esriPagingConfigSchema),
});

export const fileLocationConfigResponseSchema = Type.Object({
  locationType: Type.Optional(
    Type.Union([Type.Literal('sftp'), Type.Literal('s3'), Type.Literal('azure_storage'), Type.Literal('azure_blob')]),
  ),
  host: Type.Optional(Type.String()),
  port: Type.Optional(Type.Number()),
  path: Type.Optional(Type.String()),
  bucket: Type.Optional(Type.String()),
  container: Type.Optional(Type.String()),
  fileNamingPattern: Type.Optional(Type.String()),
  fileNamingPattern: Type.Optional(Type.String()),
  credentials: Type.Optional(fileLocationCredentialsSchema),
});
