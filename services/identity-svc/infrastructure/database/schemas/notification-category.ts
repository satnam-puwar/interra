import type { Generated } from 'kysely';
import type { EntityTable } from './base-entity-table';

export type NotificationSeverity = 'HIGH' | 'MEDIUM' | 'LOW';

export interface NotificationCategory {
  id: string;
  code: string;
  name: string;
  severity: NotificationSeverity;
  description?: string | null;
  defaultEmailEnabled: boolean;
  defaultSmsEnabled: boolean;
  defaultInAppEnabled: boolean;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
}
