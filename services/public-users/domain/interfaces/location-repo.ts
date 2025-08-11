// domain/interfaces/Location-repo.ts

import type { Location, LocationAttributes } from '@domain/entities/Location';
import type { UUID } from '@intterra/shared-domain/value-objects';

export type AddLocationRequest = LocationAttributes & {
  createdBy: UUID;
};

export interface ILocationRepository {
  save(location: AddLocationRequest): Promise<Location>;
  getById(id: UUID): Promise<Location | null>;
  update(id: UUID, updates: Partial<LocationAttributes>): Promise<Location>;
  delete(id: UUID): Promise<void>;
}
