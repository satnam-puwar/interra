import type { EntityTable } from './base-entity-table';

/**
 * ODS (Operational Data Store) Entity table schema
 * Unified entity hub for receiving ETL-integrated entities and notifying downstream services
 */
export interface ODSEntitiesTable extends EntityTable {
  /** Multi-tenant identifier for data isolation */
  tenantId: string;
  
  /** Foreign key to the integration profile that sourced this entity */
  integrationId: string;
  
  /** Type of entity being stored */
  entityType: 'perimeter' | 'map_object' | 'fire_hydrant' | 'building';
  
  /** Original identifier from the external source system */
  externalId: string;
  
  /** Name or identifier of the external source system */
  externalSource: string;
  
  /** Complete raw JSON data payload from the external source */
  entityData: unknown;
  
  /** Operational metadata (workflowRunId, ingestion timestamp, etc.) */
  syncMetadata: unknown;
  
  /** Whether this entity has been successfully synced to the destination service */
  syncedToTargetSvc: boolean;
  
  /** Timestamp when entity was successfully synced to destination service */
  syncedAt: Date | null;
}
