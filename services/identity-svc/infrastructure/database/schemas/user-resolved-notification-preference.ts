import type { NotificationSeverity } from './notification-category';
export interface UserResolvedNotificationPreference {
  userId: string;
  categoryId: string;
  code: string;
  name: string;
  severity: NotificationSeverity;
  emailEnabled: boolean;
  smsEnabled: boolean;
  inAppEnabled: boolean;
}
