import type { Location, LocationAttributes } from '@domain/entities/location';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface CreateLocationPayload {
  userId: UUID;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  radiusMiles: number;
  isPrimary: boolean;
}

export interface LocationPayload {
  userId: UUID;
  name: string;
  latitude: number;
  longitude: number;
  address: string;
  radiusMiles: number;
  isPrimary: boolean;
}

export type UpdateLocationPayload = Partial<LocationAttributes>;

export interface ILocationService {
  createLocation(payload: LocationPayload): Promise<Location>;
  getLocationById(id: UUID): Promise<Location | null>;
  getLocationsByUserId(id: UUID): Promise<Location[]>;
  updateLocation(id: UUID, updates: UpdateLocationPayload): Promise<Location>;
  deleteLocation(id: UUID): Promise<boolean>;
}
