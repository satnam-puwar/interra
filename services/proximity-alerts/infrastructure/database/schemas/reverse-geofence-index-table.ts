import type { Generated } from 'kysely';

export interface ReverseGeofenceIndexTable {
  incidentId: string;
  loiId: string;
  userId: string;
  incidentCreationTimestamp: Generated<Date>;
  distanceMeters: number;
  createdAt: Generated<Date>;
  updatedAt: Generated<Date>;
  createdBy: string;
  updatedBy: string;
}
