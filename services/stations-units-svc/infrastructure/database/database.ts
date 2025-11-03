import type { GeometryTable } from './schemas/geometry-style-table';
import type { RegionTable } from './schemas/region-table';
import type { RegionTypeTable } from './schemas/region-types-table';
import type { Station } from './schemas/stations-table';
import type { StationRegion } from './schemas/stations-regions-table';


export interface StatioAndUnitDatabase {
  'core.regions': RegionTable;
  'core.region_type': RegionTypeTable;
  'core.stations': Station;
  'core.stations_regions': StationRegion;
  'core.geometry_style': GeometryTable;
}
