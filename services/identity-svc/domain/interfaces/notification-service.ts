import type { UUID } from '@intterra/shared-domain/value-objects';

export interface NotificationPrefsData {
  emailEnabled: boolean;
  smsEnabled: boolean;
  inAppEnabled: boolean;
  phoneVerified: boolean;
  emailVerified: boolean;
  categories: {
    categoryId: string;
    categoryName: string;
    categoryCode: string;
    severity: string;
    description: string | null;
    emailOverride?: boolean | null;
    smsOverride?: boolean | null;
    inAppOverride?: boolean | null;
  }[];
  primaryEmail: string;
  primaryPhoneNumber: string | null;
}


// Command payload (what clients can send)
export interface UpdateNotificationPrefsCommand {
  emailEnabled: boolean;
  smsEnabled: boolean;
  inAppEnabled: boolean;
  categories: {
    categoryId: string;
    emailOverride?: boolean | null;
    smsOverride?: boolean | null;
    inAppOverride?: boolean | null;
  }[];
}

export interface INotificationService {
   getNotificationPreferences(userId: UUID): Promise<NotificationPrefsData | null>;
-  updateNotificationPreferences(
-    data: NotificationPrefsData,
+  updateNotificationPreferences(
+    data: UpdateNotificationPrefsCommand,
     userId: UUID,
   ): Promise<NotificationPrefsData | null>;
}

export interface INotificationService {
  getNotificationPreferences(userId: UUID): Promise<NotificationPrefsData | null>;
  updateNotificationPreferences(
    data: NotificationPrefsData,
    userId: UUID,
  ): Promise<NotificationPrefsData | null>;
}
