import type { EntityTable } from './base-entity-table';

export type LockDurationUnit = 'MINUTES' | 'HOURS' | 'DAYS' | 'WEEKS' | 'MONTHS' | 'YEARS';

export interface TenantLoginPolicyTable extends Omit<EntityTable, 'isDeleted'> {
  tenantId: string;
  userActionId: string | undefined;
  maxFailedAttempts: number | undefined;
  lockDuration: number | undefined;
  lockDurationUnit: LockDurationUnit;
  loginPolicyName: string | undefined;
  loginPolicyDescription: string | undefined;
}
