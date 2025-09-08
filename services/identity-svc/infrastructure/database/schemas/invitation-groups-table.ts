import type { MappingTable } from './base-mapping-table';

// Groups assigned when an invitation is redeemed
// Composite primary key: (invitationLinkId, groupId)
export interface InvitationLinkGroupsTable extends MappingTable {
  invitationLinkId: string;
  groupId: string;
}
