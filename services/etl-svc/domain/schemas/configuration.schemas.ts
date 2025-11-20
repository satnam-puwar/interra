/**
 * Configuration Schemas - Central Export Point
 * 
 * This file re-exports all TypeBox schemas from their organized locations.
 * Use this file for backward compatibility with existing imports.
 */

// Re-export data source schemas
export {
  DataSourceTypeSchema,
  type DataSourceType,
  DatabaseConfigSchema,
  type DatabaseConfig,
  WebServiceCredentialsSchema,
  type WebServiceCredentials,
  WebServiceConfigSchema,
  type WebServiceConfig,
  ESRICredentialsSchema,
  type ESRICredentials,
  ESRIPagingConfigSchema,
  type ESRIPagingConfig,
  ESRIConfigSchema,
  type ESRIConfig,
  FileLocationCredentialsSchema,
  type FileLocationCredentials,
  FileLocationConfigSchema,
  type FileLocationConfig,
} from './data-source.schemas';

// Re-export schedule schemas
export {
  ScheduleTypeSchema,
  type ScheduleType,
  ScheduleConfigSchema,
  type ScheduleConfig,
} from './schedule.schemas';

// Re-export entity schemas
export {
  RawEntitySchema,
  type RawEntity,
  TransformedEntitySchema,
  type TransformedEntity,
} from './entity.schemas';
