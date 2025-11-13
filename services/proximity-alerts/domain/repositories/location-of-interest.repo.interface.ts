import type { UUID } from '@intterra/shared-domain/value-objects';
import type { LocationOfInterest } from '@domain/entities/location-of-interest.entity';
import type {
  CreateLocationOfInterestPayload,
  UpdateLocationOfInterestPayload,
} from '@domain/interfaces/location-of-interest-service';

export interface ILocationOfInterestRepository {
  create(loi: CreateLocationOfInterestPayload, actorId: UUID): Promise<LocationOfInterest>;
  getById(loiId: UUID): Promise<LocationOfInterest | null>;
  getByUserId(userId: UUID): Promise<LocationOfInterest[]>;
  getEnabledByUserId(userId: UUID): Promise<LocationOfInterest[]>;
  update(loiId: UUID, updates: UpdateLocationOfInterestPayload, actorId: UUID): Promise<LocationOfInterest | null>;
  delete(loiId: UUID): Promise<boolean>;
  findEnabledWithinDistanceOfPoint(
    pointWkt: string,
    maxDistanceMeters: number,
  ): Promise<Array<{ loiId: UUID; userId: UUID; radiusMeters: number; distanceMeters: number }>>;
}
