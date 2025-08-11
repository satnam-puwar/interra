import type { ColumnType, Generated } from 'kysely';

export interface LocationTable {
  id: Generated<string>;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  radiusMiles: number;
  created_at: ColumnType<Date, string | undefined, never>;
  updated_at: ColumnType<Date, string | undefined, string>;
}