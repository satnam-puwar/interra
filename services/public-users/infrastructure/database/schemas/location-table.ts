import type { ColumnType, Generated } from 'kysely';

export interface LocationTable {
  id: Generated<string>;
  userId: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  radiusMiles: number;
  isPrimary: boolean;
  created_at: ColumnType<Date, string | undefined, never>;
  updated_at: ColumnType<Date, string | undefined, string>;
}
