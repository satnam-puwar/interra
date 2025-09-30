export interface UserNotificationCategoryPrefs {
  userId: string;
  categoryId: string;
  emailOverride?: boolean | null | undefined;
  smsOverride?: boolean | null | undefined;
  inAppOverride?: boolean | null | undefined;
  createdAt: Date;
  updatedAt: Date;
}
