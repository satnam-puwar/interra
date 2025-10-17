import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Incident } from '@domain/entities';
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
  id: string;
  name: string;
  stateId: string;
}

export interface ServiceAgencyDetails {
  id: string;
  name: string;
  tenantId: string;
}

export interface ServiceCommandTeamDetails {
  id: string;
  name: string;
  description: string | null;
  tenantId: string;
}

export interface ServiceWildfireMetadata {
  id: string;
  incidentId: string;
  cause: string | null;
  acresBurned: number | null;
  fuelType: string | null;
  containmentPercentage: number;
  expectedFullContainmentDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ServicePerimeter {
  id: string;
  incidentId: string;
  active: boolean;
  affectedArea: number | null;
  affectedAreaUnitOfMeasure: string | null;
  geom: unknown | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IncidentDetailsServiceData {
  incident: Incident;
  countyDetails: ServiceCountyDetails[];
  agencyDetails: ServiceAgencyDetails[];
  commandTeamDetails: ServiceCommandTeamDetails | null;
  wildfireMetadata: ServiceWildfireMetadata | null;
  perimeters: ServicePerimeter[];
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
