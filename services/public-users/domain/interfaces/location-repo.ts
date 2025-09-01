// domain/interfaces/Location-repo.ts

import type { Location } from '@domain/entities/location';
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
  save(location: Location): Promise<Location>;
  getById(id: UUID): Promise<Location | null>;
  getByUserId(id: UUID): Promise<Location[]>;
  delete(id: UUID): Promise<boolean>;
}
