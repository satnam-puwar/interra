import type { ColumnType } from 'kysely';

export interface UsersTable {
  id: string;
  firstName: string;
  lastName: string | null;
  email: string | null;
  phoneNumber: string | null;
  isActive: boolean;
  createdAt: ColumnType<Date, never, never>;
  updatedAt: ColumnType<Date, Date, Date>;
}
