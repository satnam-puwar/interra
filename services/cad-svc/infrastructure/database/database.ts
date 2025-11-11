import type { RegionTypeTable } from './schemas/region-type-table';
import type { GeometryStyleTable } from './schemas/geometry-style-table';
import type { RegionTable } from './schemas/regions-table';
import type { StationTable } from './schemas/station-table';
import type { StationRegionMapTable } from './schemas/station-region-map-table';

export interface CadDatabase {
  'cad_core.region_types': RegionTypeTable;
  'cad_core.geometry_styles': GeometryStyleTable;
  'cad_core.regions': RegionTable;
  'cad_core.stations': StationTable;
  'cad_core.station_region_map': StationRegionMapTable;
}
