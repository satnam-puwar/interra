import type { UUID } from '@intterra/shared-domain/value-objects';

export type CreateStationData = {
  title: string;
  description?: string | null;
  identifier?: string | null;
  agencyId: UUID;
  address1?: string | null;
  address2?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
  staffingLevel?: number | null;
};

export type StationData = {
  id: string;
  title: string;
  description?: string | null;
  agencyId: string;
};

export interface IStationRepository {
  createStation(data: CreateStationData, tenantId: UUID, createdBy: UUID): Promise<StationData>;
}
