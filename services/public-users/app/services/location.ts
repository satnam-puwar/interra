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
import { NotFoundError } from '@intterra/errors';

export class LocationService implements ILocationService {
  constructor(private readonly locationRepo: ILocationRepository) {}

  async save(payload: LocationPayload): Promise<LocationDTO> {
    const location = await this.locationRepo.save({
      userId: new UUID(payload.userId.attributes.value),
      name: payload.name,
      address: payload.address,
      latitude: payload.latitude,
      longitude: payload.longitude,
      radiusMiles: payload.radiusMiles,
      isPrimary: payload.isPrimary,
      createdBy: new UUID(payload.userId.attributes.value),
    });

    // Convert Location entity to LocationDTO using transformer
    return transformLocationToDTO(location);
  }

  async getByUserId(id: string): Promise<Location[]> {
    const uuid = new UUID(id);

    return this.locationRepo.getByUserId(uuid);
  }

  async getById(id: string): Promise<Location | null> {
    const uuid = new UUID(id);
    return this.locationRepo.getById(uuid);
  }

  async updateLocation(id: string, updates: UpdateLocationPayload): Promise<Location> {
    const uuid = new UUID(id);
    const existing = await this.locationRepo.getById(uuid);
    if (!existing) {
      throw new NotFoundError(`Location with ID ${id} not found`);
    }
    return this.locationRepo.update(uuid, updates);
  }

  async deleteLocation(id: string): Promise<boolean> {
    const uuid = new UUID(id);
    return this.locationRepo.delete(uuid);
  }
}
