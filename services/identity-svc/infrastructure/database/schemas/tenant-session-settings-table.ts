import type { EntityTable } from './base-entity-table';

export interface TenantSessionSettingsTable extends Omit<EntityTable, 'isDeleted'> {
  tenantId: string;
  maxConcurrentSessions: number;
  maxInactivePeriodSeconds: number;
}
