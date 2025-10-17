import type { Generated } from 'kysely';
import type { EntityTable } from './base-entity-table';
import type { Point } from 'geojson';

export interface IncidentsTable extends EntityTable {
  tenantId: string;
  name: string;
  description: string | null;
  incidentTypeId: string;
  incidentSubTypeId: string | null;
  incidentStatus: string;
  state: string;
  counties: string[] | null;
  startedAt: Date;
  endedAt: Date | null;
  workspaceId: string | null;
  incidentCommandTeam: string | null;
  adminUnits: string[] | null;
  locationDescription: string | null;
  geom: Point | null;
  isPublic: Generated<boolean>;
  hasAttachments: Generated<boolean>;
  parentIncidentId: string | null;
  hyperlinks: unknown[] | null; // JSONB array
}
