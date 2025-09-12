import type { MappingTable } from './base-mapping-table';

export interface GuestInvitationRolesTable extends MappingTable {
  guestInvitationId: string;
  roleId: string;
}
