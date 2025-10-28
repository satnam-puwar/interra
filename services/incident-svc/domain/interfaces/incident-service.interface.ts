import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  Agency,
  CommandTeam,
  County,
  Incident,
  Perimeter,
  WildfireMetadata,
} from '@domain/entities';
import type { Point } from 'geojson';

export interface CreateIncidentPayload {
  name: string;
  description?: string;
  incidentTypeId: UUID;
  incidentSubTypeId?: UUID;
  incidentStatus: UUID;
  state: string;
  counties?: string[];
  startedAt: Date;
  endedAt?: Date;
  workspaceId?: UUID;
  incidentCommandTeam?: UUID;
  adminUnits?: string[];
  locationDescription?: string;
  geom?: Point;
  isPublic?: boolean;
  hasAttachments?: boolean;
  parentIncidentId?: UUID;
  hyperlinks?: unknown[];
}

export interface ServiceCountyDetails {
  id: UUID;
  name: string;
  stateId: UUID;
}

export interface ServiceAgencyDetails {
  id: UUID;
  name: string;
  tenantId: UUID;
}

export interface ServiceCommandTeamDetails {
  id: UUID;
  name: string;
  description?: string | undefined;
  tenantId: UUID;
}

export interface IncidentDetailsServiceData {
  incident: Incident;
  countyDetails: County[];
  agencyDetails: Agency[];
  commandTeamDetails?: CommandTeam | undefined;
  wildfireMetadata?: WildfireMetadata | undefined;
  perimeters: Perimeter[];
}

export interface IIncidentService {
  createIncident(
    payload: CreateIncidentPayload,
    tenantId: UUID,
    principal: Principal,
  ): Promise<Incident>;
  getIncidentDetails(
    incidentId: UUID,
    tenantId: UUID,
    principal: Principal,
  ): Promise<IncidentDetailsServiceData>;
}
