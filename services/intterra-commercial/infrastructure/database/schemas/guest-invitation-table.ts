import type { Generated } from 'kysely';
import type { InvitationStatusEnum } from './types';
import type { EntityTable } from './entity-table';

export interface GuestInvitationTable extends EntityTable {
  invitationId: Generated<string>;
  email: string;
  invitationCode: string;
  tenantId: string;
  roleAssignments: string | null;
  groupAssignments: string | null;
  linkExpiresAt: Date;
  accountExpiresAt: Date;
  createdBy: string;
  status: InvitationStatusEnum;
  acceptedAt: Date | null;
}