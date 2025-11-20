/**
 * Data Source Configuration Schemas
 *
 * TypeBox schemas for different data source types and their configurations.
 * These schemas are used for validation and type inference across the application.
 */

/* eslint-disable @typescript-eslint/naming-convention */

import type { Static } from '@sinclair/typebox';
import { Type } from '@sinclair/typebox';

// ===== Data Source Type Enum =====

export const DataSourceTypeSchema = Type.Union([
  Type.Literal('database'),
  Type.Literal('web_service'),
  Type.Literal('esri_service'),
  Type.Literal('file_location'),
]);

export type DataSourceType = Static<typeof DataSourceTypeSchema>;

// ===== Database Configuration Schema =====
// NOTE: Either 'query' OR 'storedProcedure' MUST be provided (validated in use case logic)

export const DatabaseConfigSchema = Type.Object({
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
  query: Type.Optional(Type.String({ minLength: 1 })), // SQL Query - at least one of query or storedProcedure required
  storedProcedure: Type.Optional(Type.String({ minLength: 1 })), // Stored Procedure name - at least one of query or storedProcedure required
  schema: Type.Optional(Type.String()),
  ssl: Type.Optional(Type.Boolean()),
});

export type DatabaseConfig = Static<typeof DatabaseConfigSchema>;

// ===== Web Service Configuration Schema =====

export const WebServiceCredentialsSchema = Type.Object({
  username: Type.Optional(Type.String()),
  password: Type.Optional(Type.String()),
  token: Type.Optional(Type.String()),
  apiKey: Type.Optional(Type.String()),
  apiKeyHeader: Type.Optional(Type.String()),
});

export type WebServiceCredentials = Static<typeof WebServiceCredentialsSchema>;

export const WebServiceConfigSchema = Type.Object({
  endpointUrl: Type.String({ format: 'uri' }),
  serviceType: Type.Union([Type.Literal('soap'), Type.Literal('rest')]),
  authMethod: Type.Union([Type.Literal('none'), Type.Literal('basic'), Type.Literal('bearer'), Type.Literal('apiKey')]),
  credentials: Type.Optional(WebServiceCredentialsSchema),
  queryParams: Type.Optional(Type.Record(Type.String(), Type.String())),
  requestBody: Type.Optional(Type.String()),
  timeout: Type.Optional(Type.Number({ minimum: 1000 })),
});

export type WebServiceConfig = Static<typeof WebServiceConfigSchema>;

// ===== ESRI Service Configuration Schema =====

export const ESRICredentialsSchema = Type.Object({
  username: Type.Optional(Type.String()),
  password: Type.Optional(Type.String()),
  clientId: Type.Optional(Type.String()),
  clientSecret: Type.Optional(Type.String()),
  token: Type.Optional(Type.String()),
  tokenUrl: Type.Optional(Type.String({ format: 'uri' })),
});

export type ESRICredentials = Static<typeof ESRICredentialsSchema>;

export const ESRIPagingConfigSchema = Type.Object({
  pageSize: Type.Number({ minimum: 1, maximum: 2000, default: 1000 }),
  maxPages: Type.Optional(Type.Number({ minimum: 1 })),
});

export type ESRIPagingConfig = Static<typeof ESRIPagingConfigSchema>;

export const ESRIConfigSchema = Type.Object({
  serviceUrl: Type.String({ format: 'uri' }),
  layerId: Type.Optional(Type.Number({ minimum: 0 })),
  whereClause: Type.Optional(Type.String()),
  outFields: Type.Optional(Type.Array(Type.String())),
  spatialReference: Type.Optional(Type.Number()),
  credentials: Type.Optional(ESRICredentialsSchema),
  pagingConfig: Type.Optional(ESRIPagingConfigSchema),
});

export type ESRIConfig = Static<typeof ESRIConfigSchema>;

// ===== File Location Configuration Schema =====

export const FileLocationCredentialsSchema = Type.Object({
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

export type FileLocationCredentials = Static<typeof FileLocationCredentialsSchema>;

export const FileLocationConfigSchema = Type.Object({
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
  filePattern: Type.String({ minLength: 1 }), // File naming pattern/convention (REQUIRED) - e.g., '*.csv', 'data_*.json'
  fileNamingPattern: Type.Optional(Type.String()), // Deprecated - use filePattern instead
  credentials: FileLocationCredentialsSchema, // Securely stored via encryption
});

export type FileLocationConfig = Static<typeof FileLocationConfigSchema>;
