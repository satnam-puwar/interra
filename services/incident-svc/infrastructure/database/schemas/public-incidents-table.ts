import type { EntityTable } from './base-entity-table';

export interface PublicIncidentsTable extends EntityTable {
  tenantId: string;
  agency: string;
  status: string | null;
  name: string;
  description: string | null;
  hyperlinks: unknown | null; // JSONB
  startedAt: Date;
  endedAt: Date | null;
  locationName: string | null;
  geom: unknown | null; // PostGIS geometry
  incidentType: unknown | null; // JSONB
  incidentSubType: unknown | null; // JSONB
  incidentStatus: unknown | null; // JSONB
  state: unknown | null; // JSONB
  counties: string[] | null;
  countiesNorm: unknown | null; // JSONB
  commandTeam: unknown | null; // JSONB
  agencies: unknown | null; // JSONB
  radioChannels: unknown | null; // JSONB
  perimeter: unknown | null; // JSONB
  metadata: unknown | null; // JSONB
  assignedResources: unknown | null; // JSONB
  communityImpact: unknown | null; // JSONB
  evacuationOrders: unknown | null; // JSONB
}
