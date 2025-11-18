import type { RegionTypeTable } from './schemas/region-type-table';
import type { GeometryStyleTable } from './schemas/geometry-style-table';
import type { RegionTable } from './schemas/regions-table';
import type { StationTable } from './schemas/station-table';
import type { StationRegionMapTable } from './schemas/station-region-map-table';
import type { AgenciesTable } from './schemas/agencies-table';
import type { StatesTable } from './schemas/states-table';
import type { CountiesTable } from './schemas/counties-table';

export interface CadDatabase {
  'cad_core.jurisdiction_type': RegionTypeTable;
  'cad_core.geometry_style': GeometryStyleTable;
  'cad_core.jurisdictions': RegionTable;
  'cad_core.stations': StationTable;
  'cad_core.stations_jurisdictions': StationRegionMapTable;
  // shared/core lookup tables used by cad-svc
  'core.agencies': AgenciesTable;
  'lookup.states': StatesTable;
  'lookup.counties': CountiesTable;
}
