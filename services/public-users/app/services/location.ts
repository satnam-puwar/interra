// application/services/user-service.ts

import type { Location } from '@domain/entities/location';
import type { ILocationService } from '@domain/interfaces/location-service';
import type { ILocationRepository } from '@domain/interfaces/location-repo';
import type { CreateLocationPayload, UpdateLocationPayload } from '@domain/interfaces/location-service';
import { UUID } from '@intterra/shared-w3/value-objects';

export class LocationService implements ILocationService {
  constructor(private readonly locationRepo: ILocationRepository) { }

  async save(payload: CreateLocationPayload): Promise<Location> {
    return this.locationRepo.save({
      ...payload
    });
  }

  async getById(id: string): Promise<Location | null> {
    const uuid = new UUID(id);
    return this.locationRepo.getById(uuid);
  }

  async updateLocation(id: string, updates: UpdateLocationPayload): Promise<Location> {
    const uuid = new UUID(id);
    return this.locationRepo.update(uuid, updates);
  }

  async setLocationStatus(id: string, status: boolean): Promise<Location> {
    const uuid = new UUID(id);
    return this.locationRepo.update(uuid, { isActive: status });
  }
}
