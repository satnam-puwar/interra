// Re-export repository classes from the new repositories folder to preserve legacy imports
export { PgIncidentRepository } from '@infrastructure/repositories/incident.repository';
export { PgLocationOfInterestRepository } from '@infrastructure/repositories/loi.repository';
export { PgReverseGeofenceIndexRepository } from '@infrastructure/repositories/reverse-geofence-index.repository';
export { PgUserPerimeterStateRepository } from '@infrastructure/repositories/user-perimeter-state.repository';
export type { ProximityDatabase } from './database';
