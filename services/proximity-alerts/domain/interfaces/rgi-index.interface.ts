import type { UUID } from '@intterra/shared-domain/value-objects';
export interface IRGIIndexService {
  computeIncidentsForLoi(
    loiId: UUID,
    userId: UUID,
    lat: number,
    lon: number,
    radiusMeters: number,
  ): Promise<void>;
}
