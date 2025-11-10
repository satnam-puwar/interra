import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  Agency,
  CommandTeam,
  County,
  Incident,
  IncidentStatus,
  IncidentType,
  Perimeter,
  WildfireMetadata,
  ResourceUrl,
} from '@domain/entities';
import type { Point, Polygon } from 'geojson';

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
  resourceUrls: ResourceUrl[];
}

export interface UpdateIncidentPayload {
  // Core incident fields
  name?: string;
  description?: string;
  incidentTypeId?: UUID;
  incidentSubTypeId?: UUID;
  incidentStatus?: UUID;
  state?: string;
  startedAt?: Date;
  endedAt?: Date;
  workspaceId?: UUID;
  incidentCommandTeam?: UUID;
  locationDescription?: string;
  geom?: Point;
  isPublic?: boolean;
  hasAttachments?: boolean;
  parentIncidentId?: UUID;
  hyperlinks?: unknown[];

  // Related entities - these will replace existing ones
  countyIds?: UUID[];
  agencyIds?: UUID[];

  // Wildfire metadata (if incident is wildfire type)
  wildfireMetadata?: {
    cause?: UUID;
    acresBurned?: number;
    fuelType?: string;
    containmentPercentage?: number;
    expectedFullContainmentDate?: Date;
    controlDate?: Date;
  };

  // Perimeter data
  perimeter?: {
    name?: string;
    description?: string;
    active?: boolean;
    affectedArea?: number;
    affectedAreaUnitOfMeasure?: string;
    geom?: Polygon;
  };

  // Resource URLs to add
  resourceUrls?: Array<{
    name: string;
    link: string;
  }>;

  // Image URLs (stored in hyperlinks)
  imageUrls?: string[];
}

export type IncidentListSortField = 'name' | 'startedAt' | 'endedAt' | 'createdAt' | 'updatedAt';

export interface IncidentListQuery {
  tenantId: UUID;
  filters?: {
    search?: string;
    incidentStatus?: string[];
    incidentTypeId?: string[];
    agencyIds?: string[];
    isPublic?: boolean;
    startDate?: string;
  };
  sort?: {
    field: IncidentListSortField;
    direction: 'asc' | 'desc';
  };
  pagination?: {
    page: number;
    limit: number;
  };
}

export interface IncidentListServiceItem {
  incident: Incident;
  incidentStatus: IncidentStatus;
  incidentType: IncidentType;
  agencies: Agency[];
}

export interface IncidentListServiceData {
  incidents: IncidentListServiceItem[];
  pagination: {
    total: number;
    page: number;
    limit: number;
  };
}

export interface IIncidentService {
  createIncident(payload: CreateIncidentPayload, tenantId: UUID, principal: Principal): Promise<Incident>;
  updateIncident(
    incidentId: UUID,
    payload: UpdateIncidentPayload,
    tenantId: UUID,
    principal: Principal,
  ): Promise<Incident>;
  getIncidentDetails(incidentId: UUID, tenantId: UUID, principal: Principal): Promise<IncidentDetailsServiceData>;
  getIncidentList(query: IncidentListQuery, principal: Principal): Promise<IncidentListServiceData>;
}
