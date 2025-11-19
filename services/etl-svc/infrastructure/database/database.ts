import type { Generated, Insertable, Selectable, Updateable } from 'kysely';
import type { EntityTable } from './schemas/base-entity-table';

export interface IntegrationProfilesTable extends EntityTable {
  tenantId: string;
  type: 'cloud_pull';
  isActive: boolean;
  credentials: unknown; // JSONB
  destinationService: 'attachment' | 'cad' | 'incident' | null;
  // Cloud Pull specific fields
  profileName: string | null;
  dataSourceType: 'database' | 'web_service' | 'esri_service' | 'file_location' | null;
  dbConfig: unknown | null; // JSONB
  webServiceConfig: unknown | null; // JSONB
  esriConfig: unknown | null; // JSONB
  fileLocationConfig: unknown | null; // JSONB
  scheduleType: 'interval' | 'specific_time' | 'one_time' | null;
  scheduleConfig: unknown | null; // JSONB
  // Workflow tracking fields
  temporalWorkflowId: string | null;
  temporalScheduleId: string | null;
  workflowStatus: 'active' | 'paused' | 'failed' | null;
  lastRunAt: Date | null;
  nextRunAt: Date | null;
}

export interface FieldMappingsTable extends EntityTable {
  integrationProfileId: string;
  sourcePath: string;
  destinationPath: string;
}

export interface TransformationsTable extends EntityTable {
  fieldMappingId: string;
  order: number;
  transformation:
    | 'Trim'
    | 'Concatenate'
    | 'Split'
    | 'Substring'
    | 'Replace'
    | 'CaseTransform'
    | 'ToString'
    | 'ToInteger'
    | 'ToFloat'
    | 'ToBoolean'
    | 'ToDate'
    | 'DateOffset'
    | 'DateFormat'
    | 'TimezoneConvert'
    | 'GeocodeAddress'
    | 'ReverseGeocode'
    | 'DeriveDistrict'
    | 'DefaultValue'
    | 'Coalesce';
  transformationArgs: unknown; // JSONB
}

export interface WarehouseEntitiesTable extends EntityTable {
  tenantId: string;
  integrationId: string;
  entityType: 'perimeter' | 'map_object' | 'fire_hydrant' | 'building';
  externalId: string;
  externalSource: string;
  entityData: unknown; // JSONB
  syncMetadata: unknown; // JSONB
  syncedToTargetSvc: Generated<boolean>;
  syncedAt: Date | null;
}

export interface WarehouseSyncLogTable {
  id: Generated<string>;
  entityType: 'perimeter' | 'map_object' | 'fire_hydrant' | 'building';
  entityId: string;
  targetService: string;
  syncStatus: 'pending' | 'success' | 'failed';
  errorMessage: string | null;
  attemptedAt: Generated<Date>;
}

export interface ETLDatabase {
  'etl.integration_profiles': IntegrationProfilesTable;
  'etl.field_mappings': FieldMappingsTable;
  'etl.transformations': TransformationsTable;
  'warehouse.entities': WarehouseEntitiesTable;
  'warehouse.sync_log': WarehouseSyncLogTable;
}

export type IntegrationProfileRow = Selectable<IntegrationProfilesTable>;
export type InsertableIntegrationProfile = Insertable<IntegrationProfilesTable>;
export type UpdateableIntegrationProfile = Updateable<IntegrationProfilesTable>;

export type FieldMappingRow = Selectable<FieldMappingsTable>;
export type InsertableFieldMapping = Insertable<FieldMappingsTable>;
export type UpdateableFieldMapping = Updateable<FieldMappingsTable>;

export type TransformationRow = Selectable<TransformationsTable>;
export type InsertableTransformation = Insertable<TransformationsTable>;
export type UpdateableTransformation = Updateable<TransformationsTable>;

export type WarehouseEntityRow = Selectable<WarehouseEntitiesTable>;
export type InsertableWarehouseEntity = Insertable<WarehouseEntitiesTable>;
export type UpdateableWarehouseEntity = Updateable<WarehouseEntitiesTable>;

export type WarehouseSyncLogRow = Selectable<WarehouseSyncLogTable>;
export type InsertableWarehouseSyncLog = Insertable<WarehouseSyncLogTable>;
export type UpdateableWarehouseSyncLog = Updateable<WarehouseSyncLogTable>;
