import type { EntityTable } from './base-entity-table';

// Audit log of invitation link consumption events
export interface InvitationUsagesTable extends EntityTable {
  invitationLinkId: string;
  userId: string; // user (authId) who used the invitation
  usedAt: Date; // timestamp of consumption
}
