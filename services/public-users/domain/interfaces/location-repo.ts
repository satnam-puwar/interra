// domain/interfaces/Location-repo.ts

import type { Location, LocationAttributes } from '@domain/entities/location';
import type { UUID } from '@intterra/shared-domain/value-objects';

export type CreateLocationRequest = {
  userId: UUID;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  radiusMiles: number;
  isPrimary: boolean;
  createdBy: UUID;
};

export interface ILocationRepository {
  save(request: CreateLocationRequest): Promise<Location>;
  getById(id: UUID): Promise<Location | null>;
  getByUserId(id: UUID): Promise<Location[]>;
  update(id: UUID, updates: Partial<LocationAttributes>): Promise<Location>;
  delete(id: UUID): Promise<boolean>;
}
