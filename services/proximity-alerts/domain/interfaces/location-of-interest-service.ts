import type { UUID } from '@intterra/shared-domain/value-objects';

export interface CreateLocationOfInterestPayload {
  userId: UUID;
  name: string;
  description?: string | null;
  /**
   * Location is required and must be a valid WKT POINT or PostGIS format string.
   * Cannot be null or undefined.
   */
  location: string;
  radiusMeters: number;
  enabled: boolean;
  incidentCreationTimestamp?: Date | null;
}

export interface UpdateLocationOfInterestPayload {
  userId?: UUID;
  name?: string;
  description?: string | null;
  location?: string | null;
  radiusMeters?: number;
  enabled?: boolean;
  incidentCreationTimestamp?: Date | null;
}
