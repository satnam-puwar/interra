import type { Insertable, Selectable, Updateable } from 'kysely';
import type { IntegrationProfilesTable } from './schemas/integration-profile.schema';
import type { FieldMappingsTable } from './schemas/field-mapping.schema';
import type { TransformationsTable } from './schemas/transformation.schema';
import type { ODSEntitiesTable } from './schemas/ods-entity.schema';

export interface ETLDatabase {
  'etl.integration_profiles': IntegrationProfilesTable;
  'etl.field_mappings': FieldMappingsTable;
  'etl.transformations': TransformationsTable;
  'ods.entities': ODSEntitiesTable;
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

export type ODSEntityRow = Selectable<ODSEntitiesTable>;
export type InsertableODSEntity = Insertable<ODSEntitiesTable>;
export type UpdateableODSEntity = Updateable<ODSEntitiesTable>;
