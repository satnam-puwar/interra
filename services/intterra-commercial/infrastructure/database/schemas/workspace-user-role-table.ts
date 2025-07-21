import type { Generated } from 'kysely';
import type { AssignmentContextEnum } from './types';
import type { EntityTable } from './entity-table';

export interface WorkspaceUserRoleTable extends EntityTable {
  assignmentId: Generated<string>;
  workspaceId: string;
  userId: string;
  roleId: string;
  assignedAt: Generated<Date>;
  expiresAt: Date | null;
  assignedBy: string;
  active: Generated<boolean>;
  assignmentContext: AssignmentContextEnum;
}