import type { IncidentsTable } from './schemas/incidents-table';
import type { LocationsOfInterestTable } from './schemas/locations-of-interest-table';
import type { ReverseGeofenceIndexTable } from './schemas/reverse-geofence-index-table';
import type { UserPerimeterStateTable } from './schemas/user-perimeter-state-table';
import type { NotificationJobsTable } from './schemas/notification-jobs-table';
import type { NotificationHistoryTable } from './schemas/notification-history-table';

export interface ProximityDatabase {
  'proximity.incidents': IncidentsTable;
  'proximity.locations_of_interest': LocationsOfInterestTable;
  'proximity.reverse_geofence_index': ReverseGeofenceIndexTable;
  'proximity.user_perimeter_state': UserPerimeterStateTable;
  'proximity.notification_jobs': NotificationJobsTable;
  'proximity.notification_history': NotificationHistoryTable;
}
