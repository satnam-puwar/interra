import type { MappingTable } from './base-mapping-table';

// Roles assigned when an invitation is redeemed
// Composite primary key: (invitationLinkId, roleId)
export interface InvitationRolesTable extends MappingTable {
  invitationLinkId: string;
  roleId: string;
}
