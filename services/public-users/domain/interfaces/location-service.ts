import type { Location, LocationAttributes } from '@domain/entities/location';
import type { LocationDTO } from '@app/dtos/location';
import type { LocationWithModulesDTO } from '@app/dtos/location';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface CreateLocationPayload {
  name: string;
  address?: string;
  latitude: number;
  longitude?: number;
  radiusMiles?: number;
  modules?: string[];
}

export interface LocationPayload {
  name: string;
  latitude: number;
  longitude?: number;
  modules: string[];
  address?: string;
  radiusMiles?: number;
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
