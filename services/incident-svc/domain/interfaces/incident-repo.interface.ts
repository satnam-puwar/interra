import type { Incident } from '@domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface CountyDetails {
  id: string;
  name: string;
  stateId: string;
}

export interface AgencyDetails {
  id: string;
  name: string;
  tenantId: string;
}

export interface CommandTeamDetails {
  id: string;
  name: string;
  description: string | null;
  tenantId: string;
}

export interface WildfireMetadata {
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

export interface Perimeter {
  id: string;
  incidentId: string;
  active: boolean;
  affectedArea: number | null;
  affectedAreaUnitOfMeasure: string | null;
  geom: unknown | null;
  createdAt: Date;
  updatedAt: Date;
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
  getIncidentDetails(incidentId: UUID, tenantId: UUID): Promise<IncidentDetailsData>;
}
