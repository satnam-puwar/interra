import type { Principal } from '@intterra/authz';

export interface NotificationPrefsData {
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
  userData: {
    primaryEmail: string;
    primaryPhoneNumber: string | null;
  };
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
  getNotificationPreferences(principal: Principal): Promise<NotificationPrefsData | null>;
  updateNotificationPreferences(
    data: NotificationPrefsData,
    principal: Principal,
  ): Promise<NotificationPrefsData | null>;
}
