import type { Insertable, Selectable, Updateable } from 'kysely';
import type { IntegrationProfilesTable } from './schemas/integration-profile.schema';

export interface ETLDatabase {
  'etl.integration_profiles': IntegrationProfilesTable;
}

export type IntegrationProfileRow = Selectable<IntegrationProfilesTable>;
export type InsertableIntegrationProfile = Insertable<IntegrationProfilesTable>;
export type UpdateableIntegrationProfile = Updateable<IntegrationProfilesTable>;
