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
  save(station: Station, tenantId: UUID, regionIds?: Array<UUID | null>): Promise<Station>;

  // Existence checks for referenced entities. These return true when the given id exists.
  // tenantId is required for tenant-scoped tables (agencies, regions).
  agencyExists(agencyId: UUID, tenantId: UUID): Promise<boolean>;
  regionExists(regionId: UUID, tenantId: UUID): Promise<boolean>;
  stateExists(stateId: UUID): Promise<boolean>;
}
