import type { Generated } from 'kysely';

export interface CountiesTable {
  id: Generated<string>;
  stateId: string;
  fipsCounty: string;
  fipsCode: string;
  name: string;
  geom: unknown | null; // PostGIS geometry
}
