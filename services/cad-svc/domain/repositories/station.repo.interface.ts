import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Station } from '@domain/entities/station.entity';

export type CreateStationData = {
  title: string;
  description?: string | null;
  identifier?: string | null;
  agencyId: UUID;
  version: number;
  address1?: string | null;
  address2?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
  jurisdictionLevel1Id?: UUID | null;
  jurisdictionLevel2Id?: UUID | null;
  jurisdictionLevel3Id?: UUID | null;
  jurisdictionLevel4Id?: UUID | null;
  status?: string | null;
  startDate?: Date | null;
  endDate?: Date | null;
  latitude?: number | null;
  longitude?: number | null;
};

export type StationStatus = 'Operational' | 'Under Construction' | 'Out of Service';

export type StationData = {
  id: string;
  title: string;
  description?: string | null;
  agencyId: string;
};

export interface IStationRepository {
  // Save a station entity. If the station already exists (id present in DB) it will be updated,
  // otherwise inserted. tenantId is provided for multi-tenant scoping.
  save(station: Station, tenantId: UUID): Promise<Station>;
}
