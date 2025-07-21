import type { Generated } from 'kysely';
import type { WorkspaceInvitationTypeEnum, InvitationStatusEnum } from './types';
import type { EntityTable } from './entity-table';

export interface WorkspaceInvitationTable extends EntityTable {
  invitationId: Generated<string>;
  workspaceId: string;
  inviteeEmail: string | null;
  inviteeUserId: string | null;
  invitationType: WorkspaceInvitationTypeEnum;
  assignedRoles: string | null;
  invitationSent: Generated<Date>;
  expiresAt: Date;
  sentBy: string;
  status: InvitationStatusEnum;
  acceptedAt: Date | null;
}