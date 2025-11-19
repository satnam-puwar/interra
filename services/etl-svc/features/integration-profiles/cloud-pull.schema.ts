import { Type } from '@sinclair/typebox';

// Data Source Type enum
export const dataSourceTypeEnum = Type.Union([
  Type.Literal('database'),
  Type.Literal('web_service'),
  Type.Literal('esri_service'),
  Type.Literal('file_location'),
]);

// Schedule Type enum
export const scheduleTypeEnum = Type.Union([
  Type.Literal('interval'),
  Type.Literal('specific_time'),
  Type.Literal('one_time'),
]);

// Database Configuration Schema
export const databaseConfigSchema = Type.Object({
  version: Type.Optional(Type.Literal(1)),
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
  password: Type.String({ minLength: 1 }), // Will be encrypted
  query: Type.Optional(Type.String()),
  storedProcedure: Type.Optional(Type.String()),
});

// Web Service Credentials Schema
export const webServiceCredentialsSchema = Type.Object({
  version: Type.Optional(Type.Literal(1)),
  username: Type.Optional(Type.String()),
  password: Type.Optional(Type.String()),
  token: Type.Optional(Type.String()),
  apiKey: Type.Optional(Type.String()),
  apiKeyHeader: Type.Optional(Type.String()),
});

// Web Service Configuration Schema
export const webServiceConfigSchema = Type.Object({
  version: Type.Optional(Type.Literal(1)),
  endpointUrl: Type.String({ format: 'uri' }),
  serviceType: Type.Union([Type.Literal('soap'), Type.Literal('rest')]),
  authMethod: Type.Union([
    Type.Literal('none'),
    Type.Literal('basic'),
    Type.Literal('bearer'),
    Type.Literal('apiKey'),
  ]),
  credentials: Type.Optional(webServiceCredentialsSchema),
  queryParams: Type.Optional(Type.Record(Type.String(), Type.String())),
  requestBody: Type.Optional(Type.String()),
});

// ESRI Credentials Schema
export const esriCredentialsSchema = Type.Object({
  version: Type.Optional(Type.Literal(1)),
  username: Type.Optional(Type.String()),
  password: Type.Optional(Type.String()),
  clientId: Type.Optional(Type.String()),
  clientSecret: Type.Optional(Type.String()),
});

// ESRI Paging Configuration Schema
export const esriPagingConfigSchema = Type.Object({
  version: Type.Optional(Type.Literal(1)),
  pageSize: Type.Number({ minimum: 1, maximum: 2000, default: 1000 }),
  maxPages: Type.Optional(Type.Number({ minimum: 1 })),
});

// ESRI Service Configuration Schema
export const esriConfigSchema = Type.Object({
  version: Type.Optional(Type.Literal(1)),
  endpointUrl: Type.String({ format: 'uri' }),
  authMethod: Type.Union([Type.Literal('none'), Type.Literal('token'), Type.Literal('oauth')]),
  credentials: Type.Optional(esriCredentialsSchema),
  queryParams: Type.Optional(Type.Record(Type.String(), Type.String())),
  pagingConfig: Type.Optional(esriPagingConfigSchema),
});

// File Location Credentials Schema
export const fileLocationCredentialsSchema = Type.Object({
  version: Type.Optional(Type.Literal(1)),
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
});

// File Location Configuration Schema
export const fileLocationConfigSchema = Type.Object({
  version: Type.Optional(Type.Literal(1)),
  locationType: Type.Union([Type.Literal('sftp'), Type.Literal('s3'), Type.Literal('azure_storage')]),
  host: Type.Optional(Type.String()),
  path: Type.String({ minLength: 1 }),
  fileNamingPattern: Type.String({ minLength: 1 }),
  credentials: fileLocationCredentialsSchema,
});

// Schedule Configuration Schema
export const scheduleConfigSchema = Type.Object({
  version: Type.Optional(Type.Literal(1)),
  // For interval type
  intervalValue: Type.Optional(Type.Number({ minimum: 1 })),
  intervalUnit: Type.Optional(Type.Union([Type.Literal('minutes'), Type.Literal('hours')])),
  // For specific_time type
  time: Type.Optional(Type.String({ pattern: '^([0-1][0-9]|2[0-3]):[0-5][0-9]$' })),
  frequency: Type.Optional(Type.Union([Type.Literal('daily'), Type.Literal('weekly'), Type.Literal('monthly')])),
  dayOfWeek: Type.Optional(Type.Number({ minimum: 0, maximum: 6 })),
  dayOfMonth: Type.Optional(Type.Number({ minimum: 1, maximum: 31 })),
  // For one_time type
  scheduledAt: Type.Optional(Type.String({ format: 'date-time' })),
});

// Cloud Pull Profile Creation Schema
export const createCloudPullProfileRequestSchema = Type.Object({
  profileName: Type.String({ minLength: 1, maxLength: 255 }),
  tenantId: Type.Optional(Type.String({ format: 'uuid' })),
  dataSourceType: dataSourceTypeEnum,
  isActive: Type.Optional(Type.Boolean()),
  // Conditional data source configs (only one should be provided based on dataSourceType)
  dbConfig: Type.Optional(databaseConfigSchema),
  webServiceConfig: Type.Optional(webServiceConfigSchema),
  esriConfig: Type.Optional(esriConfigSchema),
  fileLocationConfig: Type.Optional(fileLocationConfigSchema),
  // Schedule configuration
  scheduleType: Type.Optional(scheduleTypeEnum),
  scheduleConfig: Type.Optional(scheduleConfigSchema),
  // Optional destination for data transformation
  destination: Type.Optional(Type.String()),
});

// Update Cloud Pull Profile Schema
export const updateCloudPullProfileRequestSchema = Type.Object({
  profileName: Type.Optional(Type.String({ minLength: 1, maxLength: 255 })),
  dataSourceType: Type.Optional(dataSourceTypeEnum),
  isActive: Type.Optional(Type.Boolean()),
  dbConfig: Type.Optional(databaseConfigSchema),
  webServiceConfig: Type.Optional(webServiceConfigSchema),
  esriConfig: Type.Optional(esriConfigSchema),
  fileLocationConfig: Type.Optional(fileLocationConfigSchema),
  scheduleType: Type.Optional(scheduleTypeEnum),
  scheduleConfig: Type.Optional(scheduleConfigSchema),
  destination: Type.Optional(Type.String()),
});

// Test Run Request Schema
export const testRunRequestSchema = Type.Object({
  profileId: Type.Optional(Type.String({ format: 'uuid' })), // For testing existing profile
  // Or inline config for new profile test
  dataSourceType: Type.Optional(dataSourceTypeEnum),
  dbConfig: Type.Optional(databaseConfigSchema),
  webServiceConfig: Type.Optional(webServiceConfigSchema),
  esriConfig: Type.Optional(esriConfigSchema),
  fileLocationConfig: Type.Optional(fileLocationConfigSchema),
  previewRecordCount: Type.Optional(Type.Number({ minimum: 1, maximum: 100, default: 10 })),
});

// Test Run Response Schema
export const testRunResponseSchema = Type.Object({
  success: Type.Boolean(),
  message: Type.String(),
  previewData: Type.Optional(Type.Array(Type.Record(Type.String(), Type.Unknown()))),
  recordCount: Type.Optional(Type.Number()),
  error: Type.Optional(Type.String()),
  executionTime: Type.Number(), // milliseconds
});
