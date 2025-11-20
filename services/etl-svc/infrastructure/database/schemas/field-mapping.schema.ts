import type { EntityTable } from './base-entity-table';

/**
 * Field Mapping table schema
 * Defines how source data fields map to destination fields
 */
export interface FieldMappingsTable extends EntityTable {
  /** Foreign key to the integration profile this mapping belongs to */
  integrationProfileId: string;
  
  /** JSONPath expression to extract data from source (e.g., '$.data.address.street') */
  sourcePath: string;
  
  /** JSONPath expression for destination field (e.g., '$.location.streetAddress') */
  destinationPath: string;
}
