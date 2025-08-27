import type { Location, LocationAttributes } from '@domain/entities/location';
import type { LocationDTO } from '@app/dtos/location';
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
  save(payload: LocationPayload): Promise<LocationDTO>;
  getById(id: string): Promise<Location | null>;
  getByUserId(id: string): Promise<Location[]>;
  updateLocation(id: string, updates: UpdateLocationPayload): Promise<Location>;
}
