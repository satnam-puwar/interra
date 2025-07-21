import type { Generated } from 'kysely';
import type { WorkspaceTypeEnum } from './types';
import type { EntityTable } from './entity-table';

export interface WorkspaceTable extends EntityTable {
  workspaceId: Generated<string>;
  tenantId: string;
  name: string;
  description: string | null;
  workspaceType: WorkspaceTypeEnum;
  businessUseCase: string | null;
  isTemporary: Generated<boolean>;
  expiresAt: Date | null;
  createdBy: string;
  active: Generated<boolean>;
  workspaceSettings: Generated<Record<string, any>>;
  securityContext: Generated<Record<string, any>>;
}