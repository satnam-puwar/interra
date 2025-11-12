import type { Generated } from 'kysely';

export interface LocationsOfInterestTable {
  loiId: Generated<string>;
  userId: string;
  name: string;
  description: string | null;
  location: string; // PostGIS GEOGRAPHY(POINT, 4326)
  radiusMeters: number;
  enabled: boolean;
  incidentCreationTimestamp: Date | null;
  notificationMethods: string[]; // e.g., ['push', 'email']
  createdAt: Generated<Date>;
  updatedAt: Generated<Date>;
  createdBy: string;
  updatedBy: string;
}
