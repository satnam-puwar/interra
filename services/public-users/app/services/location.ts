// application/services/location-service.ts

import { Location } from '@domain/entities/location';
import type {
  ILocationService,
  LocationPayload,
  UpdateLocationPayload,
} from '@domain/interfaces/location-service';
import type { ILocationRepository } from '@domain/interfaces/location-repo';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError, NotFoundError } from '@intterra/errors';

export class LocationService implements ILocationService {
  constructor(private readonly locationRepo: ILocationRepository) {}

  async createLocation(payload: LocationPayload): Promise<Location> {
    const existingLocation = await this.locationRepo.getByUserId(payload.userId);

    const normalized = payload.name.trim().toLowerCase();
    if (existingLocation.some(loc => loc.attributes.name.trim().toLowerCase() === normalized)) {
      throw new BadValueError('Location with the same name already exists');
    }

    const location = Location.create(
      {
        userId: payload.userId,
        name: payload.name,
        address: payload.address,
        latitude: payload.latitude,
        longitude: payload.longitude,
        radiusMiles: payload.radiusMiles,
        isPrimary: payload.isPrimary,
      },
      payload.userId,
    );

    return this.locationRepo.save(location);
  }

  async getLocationsByUserId(id: UUID): Promise<Location[]> {
    return this.locationRepo.getByUserId(id);
  }

  async getLocationById(id: UUID): Promise<Location | null> {
    return this.locationRepo.getById(id);
  }

  async updateLocation(id: UUID, updates: UpdateLocationPayload): Promise<Location> {
    const location = await this.locationRepo.getById(id);
    if (!location) {
      throw new NotFoundError(`Location with ID ${id.attributes.value} not found`);
    }

    if (updates.name !== undefined) location.updateName(updates.name);

    const locationGeometry = {
      address: updates.address,
      latitude: updates.latitude,
      longitude: updates.longitude,
      radiusMiles: updates.radiusMiles,
    };
    if (Object.values(locationGeometry).some(v => v !== undefined)) {
      const geometryUpdates: Partial<{
        address: string;
        latitude: number;
        longitude: number;
        radiusMiles: number;
      }> = {};
      if (updates.address !== undefined) geometryUpdates.address = updates.address;
      if (updates.latitude !== undefined) geometryUpdates.latitude = updates.latitude;
      if (updates.longitude !== undefined) geometryUpdates.longitude = updates.longitude;
      if (updates.radiusMiles !== undefined) geometryUpdates.radiusMiles = updates.radiusMiles;

      location.updateLocationGeometry(geometryUpdates);
    }
    if (updates.isPrimary !== undefined) location.updatePrimaryStatus(updates.isPrimary);

    return this.locationRepo.save(location);
  }

  async deleteLocation(id: UUID): Promise<boolean> {
    return this.locationRepo.delete(id);
  }
}
