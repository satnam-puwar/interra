// domain/interfaces/Location-repo.ts

import type { Location, LocationAttributes } from '@domain/entities/location';
import type { UUID } from '@intterra/shared-domain/value-objects';

export type CreateLocationRequest = {
  userId: string;
  name: string;
  address?: string | null;
  latitude: number;
  longitude?: number | null;
  radiusMiles?: number | null;
  isPrimary?: boolean;
  isActive?: boolean;
  createdBy: UUID;
};

export interface ILocationRepository {
  save(request: CreateLocationRequest): Promise<Location>;
  getById(id: UUID): Promise<Location | null>;
  update(id: UUID, updates: Partial<LocationAttributes>): Promise<Location>;
  delete(id: UUID): Promise<Location>;
}
