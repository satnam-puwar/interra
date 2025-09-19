import type { UUID } from '@intterra/shared-domain/value-objects';

//For save/update operations
export interface UserNotificationGlobalPrefsData {
  userId: string;
  emailEnabled: boolean;
  smsEnabled: boolean;
  inAppEnabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

// For fetch operations
export interface UserNotificationGlobalPrefs {
  emailEnabled: boolean;
  smsEnabled: boolean;
  inAppEnabled: boolean;
}

// For save/update operations
export interface UserNotificationCategoryPrefsData {
  userId: string;
  categoryId: string;
  emailOverride?: boolean | null | undefined;
  smsOverride?: boolean | null | undefined;
  inAppOverride?: boolean | null | undefined;
  createdAt: Date;
  updatedAt: Date;
}

// For fetch operations
export interface UserNotificationCategoryPrefs {
  categoryId: string;
  categoryName: string;
  categoryCode: string;
  severity: string;
  description: string | null | undefined;
  emailOverride?: boolean | null | undefined;
  smsOverride?: boolean | null | undefined;
  inAppOverride?: boolean | null | undefined;
}
export interface GlobalNotificationPrefs {
  emailEnabled: boolean;
  smsEnabled: boolean;
  inAppEnabled: boolean;
}

export interface INotificationRepo {
  getUserNotificationCategoryPrefs(userId: UUID): Promise<UserNotificationCategoryPrefs[] | null>;
  saveUserNotificationCategoryPrefs(
    data: UserNotificationCategoryPrefsData,
  ): Promise<UserNotificationCategoryPrefs | null>;
  getUserNotificationGlobalPrefs(userId: UUID): Promise<UserNotificationGlobalPrefs | null>;
  saveUserNotificationGlobalPrefs(
    data: UserNotificationGlobalPrefsData,
  ): Promise<GlobalNotificationPrefs | null>;
}
