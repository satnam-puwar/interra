import type { EntityTable } from './base-entity-table';

export type LockDurationUnit = 'MINUTES' | 'HOURS' | 'DAYS' | 'WEEKS' | 'MONTHS' | 'YEARS';

export interface TenantLoginPolicyTable extends Omit<EntityTable, 'isDeleted'> {
  tenantId: string;
  maxFailedAttempts: number;
  lockDuration: number;
  lockDurationUnit: LockDurationUnit;
  loginPolicyName: string;
  loginPolicyDescription: string | undefined;
}
