/**
 * Configuration Schemas - Central Export Point
 *
 * This file re-exports all TypeBox schemas from their organized locations.
 * Use this file for backward compatibility with existing imports.
 */

// Re-export data source schemas
export {
  dataSourceTypeSchema as DataSourceTypeSchema,
  type DataSourceType,
  databaseConfigSchema as DatabaseConfigSchema,
  type DatabaseConfig,
  webServiceCredentialsSchema as WebServiceCredentialsSchema,
  type WebServiceCredentials,
  webServiceConfigSchema as WebServiceConfigSchema,
  type WebServiceConfig,
  esriCredentialsSchema as ESRICredentialsSchema,
  type ESRICredentials,
  esriPagingConfigSchema as ESRIPagingConfigSchema,
  type ESRIPagingConfig,
  esriConfigSchema as ESRIConfigSchema,
  type ESRIConfig,
  fileLocationCredentialsSchema as FileLocationCredentialsSchema,
  type FileLocationCredentials,
  fileLocationConfigSchema as FileLocationConfigSchema,
  type FileLocationConfig,
} from './data-source.schemas';

// Re-export schedule schemas
export {
  scheduleTypeSchema as ScheduleTypeSchema,
  type ScheduleType,
  scheduleConfigSchema as ScheduleConfigSchema,
  type ScheduleConfig,
} from './schedule.schemas';

// Re-export entity schemas
export {
  rawEntitySchema as RawEntitySchema,
  type RawEntity,
  transformedEntitySchema as TransformedEntitySchema,
  type TransformedEntity,
} from './entity.schemas';
