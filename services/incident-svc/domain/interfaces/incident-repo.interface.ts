import type { Incident, Perimeter, WildfireMetadata } from '@domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface CountyDetails {
  id: UUID;
  name: string;
  stateId: UUID;
}

export interface AgencyDetails {
  id: UUID;
  name: string;
  tenantId: UUID;
}

export interface CommandTeamDetails {
  id: UUID;
  name: string;
  description?: string | undefined;
  tenantId: UUID;
}

export interface IncidentDetailsData {
  incident?: Incident | undefined;
  countyDetails: CountyDetails[];
  agencyDetails: AgencyDetails[];
  commandTeamDetails?: CommandTeamDetails | undefined;
  wildfireMetadata?: WildfireMetadata | undefined;
  perimeters: Perimeter[];
}

export interface IncidentListRepoFilters {
  search?: string;
  incidentStatus?: string[];
  incidentTypeId?: string[];
  agencyIds?: string[];
  isPublic?: boolean;
  startDate?: Date;
}

export interface IncidentListRepoSort {
  field: string;
  direction: 'asc' | 'desc';
}

export interface IncidentListRepoPagination {
  page: number;
  limit: number;
}

export interface IncidentListRepoQuery {
  tenantId: UUID;
  filters?: IncidentListRepoFilters;
  sort?: IncidentListRepoSort;
  pagination?: IncidentListRepoPagination;
}

export interface IncidentListRepoItem {
  id: UUID;
  createdAt: Date;
  updatedAt: Date;
  createdBy: UUID;
  updatedBy: UUID;
  name: string;
  description: string | null;
  incidentStatusId: UUID;
  incidentTypeId: UUID;
  state: string;
  startedAt: Date;
  endedAt: Date | null;
  isPublic: boolean;
  locationDescription: string | null;
  geom: unknown | null;
}

export interface IncidentListRepoResponse {
  incidents: IncidentListRepoItem[];
  pagination: {
    total: number;
    page: number;
    limit: number;
  };
}

export interface IIncidentRepository {
  save(incident: Incident): Promise<Incident>;
  getById(incidentId: UUID, tenantId: UUID): Promise<Incident | null>;
  getIncidentList(query: IncidentListRepoQuery): Promise<IncidentListRepoResponse>;
}
