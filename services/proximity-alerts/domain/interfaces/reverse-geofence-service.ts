import type { UUID } from '@intterra/shared-domain/value-objects';

export interface CreateReverseGeofenceIndexPayload {
  incidentId: UUID;
  loiId: UUID;
  userId: UUID;
  distanceMeters: number;
  incidentCreationTimestamp?: Date | null;
}
