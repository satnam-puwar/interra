import type { Generated } from 'kysely';

export interface ProximityDatabase {
  'proximity.incidents': {
    incidentId: Generated<string>;
    tenantId: string;
    name: string;
    description: string | null;
    location: string; // PostGIS GEOGRAPHY(POINT, 4326)
    radiusMeters: number;
    status: string;
    incidentCreationTimestamp: Generated<Date>;
    endedAt: Date | null;
    metadata: Record<string, unknown> | null;
    createdAt: Generated<Date>;
    updatedAt: Generated<Date>;
  };
  'proximity.locations_of_interest': {
    loiId: Generated<string>;
    userId: string;
    name: string;
    description: string | null;
    location: string; // PostGIS GEOGRAPHY(POINT, 4326)
    radiusMeters: number;
    enabled: boolean;
    incidentCreationTimestamp: Date | null;
    createdAt: Generated<Date>;
    updatedAt: Generated<Date>;
  };
  'proximity.reverse_geofence_index': {
    incidentId: string;
    loiId: string;
    userId: string;
    incidentCreationTimestamp: Date;
    distanceMeters: number;
    createdAt: Generated<Date>;
  };
  'proximity.user_perimeter_state': {
    userId: string;
    incidentId: string;
    isInside: boolean;
    distanceMeters: number | null;
    enteredAt: Date | null;
    lastNotifiedAt: Date | null;
    notificationCount: number;
    createdAt: Generated<Date>;
    updatedAt: Generated<Date>;
  };
}
