export interface UserNotificationGlobalPrefs {
  userId: string;
  emailEnabled: boolean;
  smsEnabled: boolean;
  inAppEnabled: boolean;
  phoneVerified: boolean;
  emailVerified: boolean;
  updatedAt: Date;
}
