import type { Generated } from 'kysely';
import type { EntityTable } from './entity-table';

export interface PolicyTable extends EntityTable {
  tenantId: string;
  policyName: string;
  policyConfig: object | null;
  policyDescription: string | null;
  isActive: Generated<boolean>;
}