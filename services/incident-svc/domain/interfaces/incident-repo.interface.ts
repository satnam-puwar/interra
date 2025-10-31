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

export interface IIncidentRepository {
  save(incident: Incident): Promise<Incident>;
  update(incident: Incident): Promise<Incident>;
  getById(incidentId: UUID, tenantId: UUID): Promise<Incident | null>;
}
