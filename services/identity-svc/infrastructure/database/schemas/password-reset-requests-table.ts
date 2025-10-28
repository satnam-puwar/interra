import type { Insertable, Selectable, Updateable } from 'kysely';

export type PasswordResetRequestStatus = 'success' | 'failed' | 'user_inactive' | 'user_not_found';

export interface PasswordResetRequestsTable {
  userId: string;
  initiatedBy: string;
  status: PasswordResetRequestStatus;
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
  deletedAt: Date | null;
}

export type PasswordResetRequest = Selectable<PasswordResetRequestsTable>;
export type NewPasswordResetRequest = Insertable<PasswordResetRequestsTable>;
export type PasswordResetRequestUpdate = Updateable<PasswordResetRequestsTable>;
