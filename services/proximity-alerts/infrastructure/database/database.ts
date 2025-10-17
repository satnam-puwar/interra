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
    incident_id: string;
    loi_id: string;
    user_id: string;
    incident_creation_timestamp: Generated<Date>;
    distance_meters: number;
    created_at: Generated<Date>;
    updated_at: Generated<Date>;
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
