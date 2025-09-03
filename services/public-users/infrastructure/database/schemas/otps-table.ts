import type { ColumnType } from 'kysely';
import type { EntityTable } from './entity-table';

export interface OtpsTable extends EntityTable {
  email: string;
  otpCode: string;
  expiresAt: ColumnType<Date, string, string>;
  isUsed: ColumnType<boolean, boolean, boolean>;
}
