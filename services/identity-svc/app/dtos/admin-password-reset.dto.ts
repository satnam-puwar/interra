// app/dtos/admin-password-reset.dto.ts

/**
 * DTO for admin-initiated password reset request
 */
export interface AdminInitiatePasswordResetDTO {
  userId: string; // Target user whose password will be reset
}

/**
 * Response after admin initiates password reset
 */
export interface AdminPasswordResetResponseDTO {
  message: string;
  email: string; // Confirmation of which email received the reset link
}

/**
 * Audit log entry for password reset attempts
 */
export interface PasswordResetAuditEntryDTO {
  id: string;
  userId: string;
  tenantId: string;
  initiatedBy: string;
  initiatorEmail: string;
  targetUserEmail: string;
  status: 'success' | 'failed' | 'user_inactive' | 'user_not_found';
  errorMessage?: string | null;
  createdAt: string; // ISO date string
}

/**
 * Query parameters for retrieving audit logs
 */
export interface AuditLogsQueryDTO {
  userId?: string;
  initiatedBy?: string;
  status?: 'success' | 'failed' | 'user_inactive' | 'user_not_found';
  startDate?: string; // ISO date string
  endDate?: string; // ISO date string
  limit?: number;
  offset?: number;
}

/**
 * Paginated response for audit logs
 */
export interface AuditLogsResponseDTO {
  logs: PasswordResetAuditEntryDTO[];
  total: number;
  limit: number;
  offset: number;
}
