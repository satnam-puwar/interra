import type { Generated } from 'kysely';
import type { AssignmentContextEnum } from './types';
import type { EntityTable } from './entity-table';

export interface UserRoleAssignmentTable extends EntityTable {
  assignmentId: Generated<string>;
  userId: string | null;
  adminId: string | null; // this admin id come from inttera admin table
  tenantId: string;
  roleId: string;
  assignedAt: Generated<Date>;
  expiresAt: Date | null;
  assignedBy: string;
  active: Generated<boolean>;
  assignmentContext: AssignmentContextEnum;
}