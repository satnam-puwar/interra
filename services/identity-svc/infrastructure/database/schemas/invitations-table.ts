import type { EntityTable } from './base-entity-table';

// Matches Postgres enum identity.invitation_target_audience
export type InvitationTargetAudience =
  | 'MY_AGENCY_USERS'
  | 'EXTERNAL_INTERRA_USERS'
  | 'ANY_AUTHENTICATED_USER';

export interface InvitationsTable extends EntityTable {
  tenantId: string;
  purpose: string | null; // optional human-friendly label
  token: string; // opaque random string (shown in URL)
  targetAudience: InvitationTargetAudience; // NOT NULL enum
  expiresAt: Date; // NOT NULL, must be > createdAt (DB constraint)
  revokedAt: Date | null; // set when revoked
  revokedBy: string | null; // user who revoked (NULL if not revoked)
  lastUsedAt: Date | null; // timestamp of last successful use
}
