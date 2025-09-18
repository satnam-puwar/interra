import type { UUID } from '@intterra/shared-domain/value-objects';

export interface NotificationPrefsData {
  userId: string;
  emailEnabled: boolean;
  smsEnabled: boolean;
  inAppEnabled: boolean;
  phoneVerified: boolean;
  emailVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
  categories: {
    categoryId: string;
    categoryName: string;
    categoryCode: string;
    severity: string;
    description: string | null;
    emailOverride?: boolean | null;
    smsOverride?: boolean | null;
    inAppOverride?: boolean | null;
    createdAt: Date;
    updatedAt: Date;
  }[];
  primaryEmail: string;
  primaryPhoneNumber: string | null;
}
export interface INotificationService {
  getNotificationPreferences(userId: UUID): Promise<NotificationPrefsData | null>;
  updateNotificationPreferences(
    data: NotificationPrefsData,
    userId: UUID,
  ): Promise<NotificationPrefsData | null>;
}
