import type { ColumnType } from 'kysely';
import type { EntityTable } from './base-entity-table';
import type {
  DatabaseConfig,
  WebServiceConfig,
  ESRIConfig,
  FileLocationConfig,
  ScheduleConfig,
} from '@domain/schemas/configuration.schemas';
import type { FieldMappingsConfig } from '@domain/schemas/field-mapping.schemas';

/**
 * Integration Profile table schema
 * Stores configuration for all types of data integrations (Cloud Pull, Webhooks, etc.)
 */
export interface IntegrationProfilesTable extends EntityTable {
  /** Multi-tenant identifier for data isolation */
  tenantId: string;

  /** Integration type: currently supports 'cloud_pull', future: 'webhook', 'push' */
  type: 'cloud_pull';

  /** Whether this integration profile is actively running */
  isActive: boolean;

  /** Target entity type where synced entities should be transformed to */
  targetEntityType: 'incident' | null;

  /** Whether to batch entities during ETL processing */
  shouldBatchEntities: boolean;

  // ===== Cloud Pull Configuration =====

  /** Human-readable name for the integration profile */
  profileName: string | null;

  /** Type of data source to pull from */
  dataSourceType: 'database' | 'web_service' | 'esri_service' | 'file_location' | null;

  /** Database connection configuration (host, port, credentials, query) */
  dbConfig: ColumnType<DatabaseConfig | null, string | null, string | null>;

  /** Web service configuration (endpoint, auth, params) */
  webServiceConfig: ColumnType<WebServiceConfig | null, string | null, string | null>;

  /** ESRI ArcGIS service configuration (endpoint, auth, paging) */
  esriConfig: ColumnType<ESRIConfig | null, string | null, string | null>;

  /** File storage location configuration (SFTP, S3, Azure) */
  fileLocationConfig: ColumnType<FileLocationConfig | null, string | null, string | null>;

  /** How often/when to run the integration */
  scheduleType: 'interval' | 'specific_time' | 'one_time' | null;

  /** Schedule details (interval value, time, frequency) */
  scheduleConfig: ColumnType<ScheduleConfig | null, string | null, string | null>;

  /** Field mappings with transformations (stored as JSONB) */
  fieldMappings: ColumnType<FieldMappingsConfig | null, string | null, string | null>;

  // ===== Temporal Workflow Integration =====

  /** Temporal workflow ID for this integration's execution logic */
  temporalWorkflowId: string | null;

  /** Temporal schedule ID for automated recurring execution */
  temporalScheduleId: string | null;
}
