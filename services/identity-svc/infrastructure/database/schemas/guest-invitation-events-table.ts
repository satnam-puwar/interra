import type { EntityTable } from './base-entity-table';

export interface GuestInvitationEventsTable extends EntityTable {
  guestInvitationId: string;
  eventType: string;
  occurredAt: Date;
  actorId: string | null;
  metadata: Record<string, unknown>;
}
