// domain/interfaces/password-reset-audit-repo.interface.ts

import type { UUID } from '@intterra/shared-domain/value-objects';
import type { PasswordResetStatus } from '../../infrastructure/database/schemas/password-reset-audit-table';

export interface PasswordResetAuditEntry {
  id?: UUID;
  userId: UUID;
  tenantId: UUID;
  initiatedBy: UUID;
  initiatorEmail: string;
  targetUserEmail: string;
  status: PasswordResetStatus;
  errorMessage?: string | null;
  createdAt?: Date;
}

export interface AuditLogFilters {
  tenantId: UUID;
  userId?: UUID;
  initiatedBy?: UUID;
  status?: PasswordResetStatus;
  startDate?: Date;
  endDate?: Date;
  limit?: number;
  offset?: number;
}

export interface IPasswordResetAuditRepository {
  /**
   * Log a password reset attempt
   */
  logResetAttempt(entry: PasswordResetAuditEntry): Promise<void>;

  /**
   * Retrieve audit logs with optional filters
   */
  getAuditLogs(filters: AuditLogFilters): Promise<PasswordResetAuditEntry[]>;

  /**
   * Get total count of audit logs matching filters (for pagination)
   */
  countAuditLogs(filters: AuditLogFilters): Promise<number>;
}
