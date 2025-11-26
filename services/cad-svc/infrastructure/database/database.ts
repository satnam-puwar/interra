import type { JurisdictionTypeTable } from './schemas/jurisdiction-type-table';
import type { GeometryStyleTable } from './schemas/geometry-style-table';
import type { JurisdictionTable } from './schemas/jurisdictions';
import type { StationTable } from './schemas/station-table';
import type { StationJurisdictionMapTable } from './schemas/station-jurisdiction-map-table';
import type { AgenciesTable } from './schemas/agencies-table';
import type { StatesTable } from './schemas/states-table';
import type { CountiesTable } from './schemas/counties-table';

export interface CadDatabase {
  'cad_core.jurisdiction_type': JurisdictionTypeTable;
  'cad_core.geometry_style': GeometryStyleTable;
  'cad_core.jurisdictions': JurisdictionTable;
  'cad_core.stations': StationTable;
  'cad_core.stations_jurisdictions': StationJurisdictionMapTable;
  // shared/core lookup tables used by cad-svc
  'core.agencies': AgenciesTable;
  'lookup.states': StatesTable;
  'lookup.counties': CountiesTable;
}
