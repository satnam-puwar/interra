import type { Generated } from 'kysely';

export interface IncidentsTable {
  incidentId: Generated<string>;
  tenantId: string;
  name: string;
  description: string | null;
  location: string; // PostGIS GEOGRAPHY(POINT, 4326)
  radiusMeters: number;
  status: string;
  incidentCreationTimestamp: Generated<Date>;
  endedAt: Date | null;
  metadata: Record<string, unknown> | null;
  createdAt: Generated<Date>;
  updatedAt: Generated<Date>;
}
