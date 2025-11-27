import type { EntityTable } from './entity-table';

export interface StationJurisdictionMapTable extends EntityTable {
  tenantId: string;
  version: number;
  active: boolean;
  stationId: string;
  jurisdictionId: string;
}
