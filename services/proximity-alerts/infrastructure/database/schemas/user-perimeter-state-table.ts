import type { Generated } from 'kysely';

export interface UserPerimeterStateTable {
  userId: string;
  incidentId: string;
  isInside: boolean;
  distanceMeters: number | null;
  enteredAt: Date | null;
  lastNotifiedAt: Date | null;
  notificationCount: number;
  createdAt: Generated<Date>;
  updatedAt: Generated<Date>;
}
