import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Station } from '@domain/entities/station.entity';

export interface IStationRepository {
  save(station: Station, regionIds?: Array<UUID | null>): Promise<Station>;
}
