import type { UUID } from '@intterra/shared-domain/value-objects';

export interface UserNotificationGlobalPrefsData {
  userId: string;
  emailEnabled: boolean;
  smsEnabled: boolean;
  inAppEnabled: boolean;
  phoneVerified: boolean;
  emailVerified: boolean;
  updatedAt: Date;
  createdAt: Date;
}

export interface UserNotificationCategoryPrefsData {
  userId: string;
  categoryId: string;
  emailOverride?: boolean | null | undefined;
  smsOverride?: boolean | null | undefined;
  inAppOverride?: boolean | null | undefined;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserNotificationCategoryPrefs {
  userId: string;
  categoryId: string;
  categoryName: string;
  categoryCode: string;
  severity: string;
  description: string | null | undefined;
  emailOverride?: boolean | null | undefined;
  smsOverride?: boolean | null | undefined;
  inAppOverride?: boolean | null | undefined;
  createdAt: Date;
  updatedAt: Date;
}

export interface INotificationRepo {
  getUserNotificationCategoryPrefs(userId: UUID): Promise<UserNotificationCategoryPrefs[] | null>;
  saveUserNotificationCategoryPrefs(
    data: UserNotificationCategoryPrefsData,
  ): Promise<string | null>;
  getUserNotificationGlobalPrefs(userId: UUID): Promise<UserNotificationGlobalPrefsData | null>;
  saveUserNotificationGlobalPrefs(data: UserNotificationGlobalPrefsData): Promise<string | null>;
}
