import type { Generated, Insertable, Selectable, Updateable } from 'kysely';

/**
 * Represents the status of a password reset request.
 */
export type PasswordResetRequestStatus = 'success' | 'failed' | 'user_inactive' | 'user_not_found';

/**
 * Represents the password_reset_requests table in the database.
 * This table logs all admin-initiated password reset requests.
 */
export interface PasswordResetRequestsTable {
  /**
   * Primary key
   */
  id: Generated<string>;
  /**
   * Foreign key to the user whose password is being reset
   */
  user_id: string;
  /**
   * Foreign key to the user who initiated the password reset
   */
  initiated_by: string;
  /**
   * Status of the password reset attempt
   */
  status: PasswordResetRequestStatus;
  /**
   * Timestamp when the reset was initiated
   */
  created_at: Generated<Date>;
  /**
   * User who created this record
   */
  created_by: string;
  /**
   * Timestamp when the record was last updated
   */
  updated_at: Generated<Date>;
  /**
   * User who last updated this record
   */
  updated_by: string;
  /**
   * Soft delete timestamp
   */
  deleted_at: Date | null;
}

export type PasswordResetRequest = Selectable<PasswordResetRequestsTable>;
export type NewPasswordResetRequest = Insertable<PasswordResetRequestsTable>;
export type PasswordResetRequestUpdate = Updateable<PasswordResetRequestsTable>;
