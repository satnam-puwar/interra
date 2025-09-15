export interface ResolvedUserNotificationPreference {
  userId: string;
  categoryId: string;
  code: string;
  name: string;
  severity: NotificationSeverity;
  emailEnabled: boolean;
  smsEnabled: boolean;
  inAppEnabled: boolean;
}