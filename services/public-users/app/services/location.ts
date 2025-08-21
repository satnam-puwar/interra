// application/services/location-service.ts

import type { Location } from '@domain/entities/location';
import type {
  ILocationService,
  LocationPayload,
  UpdateLocationPayload,
} from '@domain/interfaces/location-service';
import type { ILocationRepository } from '@domain/interfaces/location-repo';
import type { LocationDTO } from '@app/dtos/location';
import { transformLocationToDTO } from '@app/dtos/location';
import { UUID } from '@intterra/shared-domain/value-objects';

export class LocationService implements ILocationService {
  constructor(private readonly locationRepo: ILocationRepository) {}

  async save(payload: LocationPayload): Promise<LocationDTO> {
    const location = await this.locationRepo.save({
      userId: new UUID(payload.userId.attributes.value),
      name: payload.name,
      address: payload.address ?? null,
      latitude: payload.latitude,
      longitude: payload.longitude ?? null,
      radiusMiles: payload.radiusMiles ?? null,
      isPrimary: payload.isPrimary ?? false,
      isActive: true,
      createdBy: new UUID('a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'), // Default createdBy
    });

    // Convert Location entity to LocationDTO using transformer
    return transformLocationToDTO(location);
  }

  async getByUserId(id: string): Promise<Location[]> {
    const uuid = new UUID(id);

    return this.locationRepo.getByUserId(uuid);
  }

  async updateLocation(id: string, updates: UpdateLocationPayload): Promise<Location> {
    const uuid = new UUID(id);
    return this.locationRepo.update(uuid, updates);
  }

  async deleteLocation(id: string): Promise<boolean> {
    const uuid = new UUID(id);
    return this.locationRepo.delete(uuid);
  }
}
