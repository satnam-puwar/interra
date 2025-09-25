import type { Principal } from '@intterra/authz';

// Add this import or type definition for UUID
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface NotificationPrefsResponseData {
  emailEnabled: boolean;
  smsEnabled: boolean;
  inAppEnabled: boolean;
  categories: {
    categoryId: string;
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
    categoryId: string;
    categoryName: string;
    categoryCode: string;
    severity: string;
    description: string | null | undefined;
    emailOverride?: boolean | null;
    smsOverride?: boolean | null;
    inAppOverride?: boolean | null;
  }[];
}

// Command payload (what clients can send)
export interface UpdateNotificationPrefsCommand {
  emailEnabled: boolean;
  smsEnabled: boolean;
  inAppEnabled: boolean;
  categories: {
    categoryId: UUID;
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
