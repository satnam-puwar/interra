import type { NotificationSeverity } from './notification-category';
export interface UserResolveNotificationPreference {
  userId: string;
  categoryId: string;
  code: string;
  name: string;
  severity: NotificationSeverity;
  emailEnabled: boolean;
  smsEnabled: boolean;
  inAppEnabled: boolean;
}
