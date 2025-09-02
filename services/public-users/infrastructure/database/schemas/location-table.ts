import type { EntityTable } from './entity-table';

export interface LocationTable extends EntityTable {
  userId: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  radiusMiles: number;
  isPrimary: boolean;
}
