// application/services/location-service.ts

import type { Location } from '@domain/entities/location';
import type { ILocationService, LocationPayload, UpdateLocationPayload } from '@domain/interfaces/location-service';
import type { ILocationRepository } from '@domain/interfaces/location-repo';
import type { LocationDTO, LocationWithModulesDTO } from '@app/dtos/location';
import { transformLocationToDTO } from '@app/dtos/location';
import { UUID } from '@intterra/shared-domain/value-objects';

export class LocationService implements ILocationService {
  constructor(private readonly locationRepo: ILocationRepository) { }

  async save(payload: LocationPayload): Promise<LocationDTO> {
    const location = await this.locationRepo.save({
      userId: payload.userId,
      name: payload.name,
      address: payload.address ?? null,
      latitude: payload.latitude,
      longitude: payload.longitude ?? null,
      radiusMiles: payload.radiusMiles ?? null,
      isPrimary: payload.isPrimary ?? false,
      isActive: true,
      createdBy: new UUID('a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d') // Default createdBy
    });

    // Convert Location entity to LocationDTO using transformer
    return transformLocationToDTO(location);
  }

  async getById(id: string): Promise<Location | null> {
    const uuid = new UUID(id);
    
    return this.locationRepo.getById(uuid);
  }

  async updateLocation(id: string, updates: UpdateLocationPayload): Promise<Location> {
    const uuid = new UUID(id);
    return this.locationRepo.update(uuid, updates);
  }

  async setLocationModuleStatus(locationId: string, moduleId: string, status: boolean): Promise<void> {
    // Implementation for setting location module status
    // This would typically involve updating a relation table
    throw new Error('Not implemented yet');
  }

  async getLocationModules(locationId: string): Promise<Array<{
    id: UUID;
    name: string;
    address: string | null;
    latitude: number;
    longitude: number;
  }>> {
    // Implementation for getting location modules
    // This would typically involve querying a relation table
    throw new Error('Not implemented yet');
  }
  async deleteLocation(id: string): Promise<Location> {
    const uuid = new UUID(id);
    return this.locationRepo.delete(uuid);
  }
  async searchLocationsWithModules(query: string): Promise<LocationWithModulesDTO[]> {
    // Implementation for searching locations with modules
    throw new Error('Not implemented yet');
  }
}
