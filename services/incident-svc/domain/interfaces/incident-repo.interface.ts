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
  description: string | null;
  tenantId: UUID;
}

export interface IncidentDetailsData {
  incident: Incident | null;
  countyDetails: CountyDetails[];
  agencyDetails: AgencyDetails[];
  commandTeamDetails: CommandTeamDetails | null;
  wildfireMetadata: WildfireMetadata | null;
  perimeters: Perimeter[];
}

export interface IIncidentRepository {
  save(incident: Incident): Promise<Incident>;
  getById(incidentId: UUID, tenantId: UUID): Promise<Incident | null>;
}
