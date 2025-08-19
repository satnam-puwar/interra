import type { Location, LocationAttributes } from '@domain/entities/location';
import type { LocationDTO } from '@app/dtos/location';
import type { LocationWithModulesDTO } from '@app/dtos/location';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface CreateLocationPayload {
  userId: string;
  name: string;
  address?: string;
  latitude: number;
  longitude?: number;
  radiusMiles?: number;
  isPrimary?: number;
  modules?: string[];
}

export interface LocationPayload {
  userId: string;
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
  getById(id: string): Promise<Location | null>;
  updateLocation(id: string, updates: UpdateLocationPayload): Promise<Location>;
  setLocationModuleStatus(LocationId: string, moduleId: string, status: boolean): Promise<void>;
  getLocationModules(
    locationId: string
  ): Promise<
    Array<{
      id: UUID;
      name: string;
      address: string | null;
      latitude:number,
      longitude:number,
    }>
  >;

  searchLocationsWithModules(query: string): Promise<LocationWithModulesDTO[]>;
}
