import type { Generated } from 'kysely';
import type { MembershipStatusEnum } from './types';
import type { EntityTable } from './entity-table';

export interface CrossTenantGroupMemberTable extends EntityTable {
  membershipId: Generated<string>;
  userId: number;
  groupId: number;
  userSourceTenantId: number;
  groupOwnerTenantId: number;
  membershipStatus: MembershipStatusEnum;
  joinedAt: Generated<Date>;
  expiresAt: Date | null;
  addedBy: string;
  active: Generated<boolean>;
  memberContext: Generated<Record<string, any>>;
}