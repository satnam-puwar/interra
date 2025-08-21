import type { Location, LocationAttributes } from '@domain/entities/location';
import type { LocationDTO } from '@app/dtos/location';
import type { LocationWithModulesDTO } from '@app/dtos/location';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface CreateLocationPayload {
  userId: UUID;
  name: string;
  address?: string;
  latitude: number;
  longitude?: number;
  radiusMiles?: number;
  isPrimary?: number;
  modules?: string[];
}

export interface LocationPayload {
  userId: UUID;
  name: string;
  latitude: number;
  longitude?: number;
  modules: string[];
  address?: string;
  radiusMiles?: number;
  isPrimary?: boolean;
}

export type UpdateLocationPayload = Partial<LocationAttributes>;

export interface ILocationService {
  save(payload: LocationPayload): Promise<LocationDTO>;
  getByUserId(id: string): Promise<Location[]>;
  updateLocation(id: string, updates: UpdateLocationPayload): Promise<Location>;
}
