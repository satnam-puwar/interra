import type { EntityTable } from './base-entity-table';

/**
 * Transformation table schema
 * Defines data transformations to apply during field mapping
 */
export interface TransformationsTable extends EntityTable {
  /** Foreign key to the field mapping this transformation belongs to */
  fieldMappingId: string;
  
  /** Execution order when multiple transformations are chained (1, 2, 3...) */
  order: number;
  
  /** Type of transformation to apply */
  transformation:
    // String transformations
    | 'Trim'
    | 'Concatenate'
    | 'Split'
    | 'Substring'
    | 'Replace'
    | 'CaseTransform'
    // Type conversions
    | 'ToString'
    | 'ToInteger'
    | 'ToFloat'
    | 'ToBoolean'
    // Date transformations
    | 'ToDate'
    | 'DateOffset'
    | 'DateFormat'
    | 'TimezoneConvert'
    // Geo transformations
    | 'GeocodeAddress'
    | 'ReverseGeocode'
    | 'DeriveDistrict'
    // Value handling
    | 'DefaultValue'
    | 'Coalesce';
  
  /** Transformation-specific parameters stored as JSONB */
  transformationArgs: unknown;
}
