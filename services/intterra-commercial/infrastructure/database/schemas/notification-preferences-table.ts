import type { Generated } from 'kysely';
import type { EntityTable } from './entity-table';

export interface NotificationPreferencesTable extends EntityTable {
  preferenceId: Generated<string>;
  userId: string;
  emailEnabled: Generated<boolean>;
  smsEnabled: Generated<boolean>;
  inAppEnabled: Generated<boolean>;
  categoryPreferences: Generated<{
    security_alerts: { email: boolean; sms: boolean; in_app: boolean };
    system_updates: { email: boolean; sms: boolean; in_app: boolean };
    task_assignments: { email: boolean; sms: boolean; in_app: boolean };
    incident_updates: { email: boolean; sms: boolean; in_app: boolean };
  }>;
}