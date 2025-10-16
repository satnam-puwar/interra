import type { EntityTable } from './base-entity-table';

export interface GuestInvitationsTable extends EntityTable {
  tenantId: string;
  email: string;
  token: string;
  linkExpiresAt: Date;
  accountExpiresAt: Date;
  purpose: string | null;
  acceptedAt: Date | null;
  acceptedUserId: string | null;
  revokedAt: Date | null;
  revokedBy: string | null;
  emailVerificationToken: string | null;
}
