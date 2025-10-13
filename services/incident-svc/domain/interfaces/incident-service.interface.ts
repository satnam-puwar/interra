import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Incident } from '@domain/entities';

export interface CreateIncidentPayload {
  tenantId: UUID;
  name: string;
  description?: string | null;
  incidentTypeId: UUID;
  incidentSubTypeId?: UUID | null;
  incidentStatus: UUID;
  state: string;
  counties?: string[] | null;
  startedAt: Date;
  endedAt?: Date | null;
  workspaceId?: UUID | null;
  incidentCommandTeam?: UUID | null;
  adminUnits?: string[] | null;
  locationDescription?: string | null;
  geom?: unknown | null;
  isPublic?: boolean;
  hasAttachments?: boolean;
  parentIncidentId?: UUID | null;
  hyperlinks?: unknown[] | null;
}

export interface IIncidentService {
  createIncident(payload: CreateIncidentPayload, principal: Principal): Promise<Incident>;
}
