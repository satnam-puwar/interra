import type { Principal } from '@intterra/authz';

// Add this import or type definition for UUID
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface NotificationPrefsResponseData {
  emailEnabled: boolean;
  smsEnabled: boolean;
  inAppEnabled: boolean;
  categories: {
    categoryId: UUID;
    categoryName: string;
    categoryCode: string;
    severity: string;
    description: string | null | undefined;
    emailOverride?: boolean | null;
    smsOverride?: boolean | null;
    inAppOverride?: boolean | null;
  }[];
}

export interface NotificationPrefsRequestData {
  userId: string;
  emailEnabled: boolean;
  smsEnabled: boolean;
  inAppEnabled: boolean;
  categories: {
    categoryId: UUID;
    categoryName: string;
    categoryCode: string;
    severity: string;
    description: string | null | undefined;
    emailOverride?: boolean | null;
    smsOverride?: boolean | null;
    inAppOverride?: boolean | null;
  }[];
}
export interface INotificationService {
  getNotificationPreferences(
    userId: UUID,
    principal: Principal,
  ): Promise<NotificationPrefsResponseData | null>;
  updateNotificationPreferences(
    data: NotificationPrefsRequestData,
    principal: Principal,
  ): Promise<NotificationPrefsResponseData | null>;
}
