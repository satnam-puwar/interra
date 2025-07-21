import type { Generated } from 'kysely';
import type { InvitationTypeEnum } from './types';
import type { EntityTable } from './entity-table';

export interface InvitationLinkTable extends EntityTable {
  invitationId: Generated<string>;
  invitationCode: string;
  purpose: string | null;
  targetAudience: string | null;
  tenantId: string;
  roleAssignments: string | null;
  groupAssignments: string | null;
  createdAt: Generated<Date>;
  expiresAt: Date;
  active: Generated<boolean>;
  invitationType: InvitationTypeEnum;
}