import type { Generated, Insertable, Selectable, Updateable } from 'kysely';
import type { EntityTable } from './schemas/base-entity-table';

export interface IntegrationProfilesTable extends EntityTable {
  tenantId: string;
  type: 'configurable' | 'OLEG' | 'Geotab' | 'Skymira';
  isActive: boolean;
  credentials: unknown; // JSONB
  connectionSettings: unknown | null; // JSONB
  destination: 'incident' | 'map_object' | 'fire_hydrant' | 'building_perimeter' | null;
  triggerIntervalSeconds: number | null;
  triggerCronSchedule: string | null;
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

export interface WorkflowConfigsTable extends EntityTable {
  tenantId: string | null;
  integrationProfileId: string | null;
  name: string;
  description: string | null;
  type: 'built-in-integration' | 'configurable-integration' | 'scheduled-import';
  status: 'active' | 'paused' | 'completed' | 'failed';
  temporalWorkflowId: string | null;
  scheduleId: string | null;
  config: unknown; // JSONB
  lastRunAt: Date | null;
  nextRunAt: Date | null;
}

export interface WarehouseIncidentsTable extends EntityTable {
  tenantId: string;
  externalId: string;
  externalSource: string;
  incidentNumber: string;
  description: string | null;
  status: string;
  locationAddress: string | null;
  locationLatitude: number | null;
  locationLongitude: number | null;
  occurredAt: Date;
  rawData: unknown; // JSONB
  syncedToIncidentSvc: Generated<boolean>;
  syncedAt: Date | null;
}

export interface WarehouseSyncLogTable {
  id: Generated<string>;
  entityType: 'incident';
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
  'etl.workflow_configs': WorkflowConfigsTable;
  'warehouse.incidents': WarehouseIncidentsTable;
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

export type WorkflowConfigRow = Selectable<WorkflowConfigsTable>;
export type InsertableWorkflowConfig = Insertable<WorkflowConfigsTable>;
export type UpdateableWorkflowConfig = Updateable<WorkflowConfigsTable>;

export type WarehouseIncidentRow = Selectable<WarehouseIncidentsTable>;
export type InsertableWarehouseIncident = Insertable<WarehouseIncidentsTable>;
export type UpdateableWarehouseIncident = Updateable<WarehouseIncidentsTable>;

export type WarehouseSyncLogRow = Selectable<WarehouseSyncLogTable>;
export type InsertableWarehouseSyncLog = Insertable<WarehouseSyncLogTable>;
export type UpdateableWarehouseSyncLog = Updateable<WarehouseSyncLogTable>;
