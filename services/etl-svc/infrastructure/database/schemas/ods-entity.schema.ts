import type { ColumnType } from 'kysely';
import type { EntityTable } from './base-entity-table';
import type { RawEntity, TransformedEntity, ODSEntityType } from '@domain/schemas/configuration.schemas';

/**
 * ODS (Operational Data Store) Entity table schema
 * Unified entity hub for receiving ETL-integrated entities and notifying downstream services
 */
export interface ODSEntitiesTable extends EntityTable { 
  /** Foreign key to the integration profile that sourced this entity */
  integrationId: string;
  
  /** Type of entity (incident, unit, personnel, etc.) */
  entityType: ODSEntityType;
  
  /** Original identifier from the external source system */
  externalId: string;
  
  /** Complete raw JSON data payload from the external source */
  rawEntity: ColumnType<RawEntity, RawEntity | string, RawEntity | string>;

  /** Transformed entity data after applying mapping/configuration */
  transformedEntity: ColumnType<TransformedEntity, TransformedEntity | string, TransformedEntity | string>;
}
