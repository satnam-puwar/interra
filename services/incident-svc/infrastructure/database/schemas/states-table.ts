import type { Generated } from 'kysely';

export interface StatesTable {
  id: Generated<string>;
  fipsState: string;
  name: string;
  geom: unknown; // PostGIS geometry
}
