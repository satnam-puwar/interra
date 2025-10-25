import type { IncidentsTable } from './schemas/incidents-table';
import type { LocationsOfInterestTable } from './schemas/locations-of-interest-table';
import type { ReverseGeofenceIndexTable } from './schemas/reverse-geofence-index-table';
import type { UserPerimeterStateTable } from './schemas/user-perimeter-state-table';

export interface ProximityDatabase {
  'proximity.incidents': IncidentsTable;
  'proximity.locations_of_interest': LocationsOfInterestTable;
  'proximity.reverse_geofence_index': ReverseGeofenceIndexTable;
  'proximity.user_perimeter_state': UserPerimeterStateTable;
}
