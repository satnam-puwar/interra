import type { Generated } from 'kysely';

// SessionManagementTable: Special case - doesn't extend EntityTable as it's transient data
export interface SessionManagementTable {
  sessionId: Generated<string>; // Primary key specific to sessions
  userId: string; // Foreign key to user
  sessionToken: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: Generated<Date>; // When session was created
  updatedAt: Generated<Date>; // When session was last updated
  lastActivity: Generated<Date>; // Session-specific timestamp
  expireAt: Date; // Session-specific expiration
  isActive: Generated<boolean>;
  deviceFingerprint: string | null;
}