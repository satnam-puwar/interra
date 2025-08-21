import type { ColumnType, Generated } from 'kysely';

export interface OtpsTable {
  id: Generated<string>;
  email: string;
  otp_code: string;
  expires_at: ColumnType<Date, string, string>;
  is_used: ColumnType<boolean, boolean, boolean>;
  created_at: ColumnType<Date, string | undefined, never>;
  updated_at: ColumnType<Date, string | undefined, string>;
}
