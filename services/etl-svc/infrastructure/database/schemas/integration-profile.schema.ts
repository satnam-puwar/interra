import type { EntityTable } from './base-entity-table';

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
  
  /** Authentication credentials (API keys, tokens, passwords) stored as encrypted JSONB */
  credentials: unknown;
  
  /** Target service where synced entities should be sent */
  destinationService: 'attachment' | 'cad' | 'incident' | null;
  
  // ===== Cloud Pull Configuration =====
  
  /** Human-readable name for the integration profile */
  profileName: string | null;
  
  /** Type of data source to pull from */
  dataSourceType: 'database' | 'web_service' | 'esri_service' | 'file_location' | null;
  
  /** Database connection configuration (host, port, credentials, query) */
  dbConfig: unknown | null;
  
  /** Web service configuration (endpoint, auth, params) */
  webServiceConfig: unknown | null;
  
  /** ESRI ArcGIS service configuration (endpoint, auth, paging) */
  esriConfig: unknown | null;
  
  /** File storage location configuration (SFTP, S3, Azure) */
  fileLocationConfig: unknown | null;
  
  /** How often/when to run the integration */
  scheduleType: 'interval' | 'specific_time' | 'one_time' | null;
  
  /** Schedule details (interval value, time, frequency) */
  scheduleConfig: unknown | null;
  
  // ===== Temporal Workflow Integration =====
  
  /** Temporal workflow ID for this integration's execution logic */
  temporalWorkflowId: string | null;
  
  /** Temporal schedule ID for automated recurring execution */
  temporalScheduleId: string | null;
  
}
