import type { NotificationPrefsResponseData } from '@domain/interfaces/notification-service';

interface ResponseData {
  emailEnabled: boolean;
  smsEnabled: boolean;
  inAppEnabled: boolean;
  categories: {
    categoryId: string;
    categoryName: string;
    categoryCode: string;
    severity: string;
    description: string | null | undefined;
    emailOverride?: boolean | null | undefined;
    smsOverride?: boolean | null | undefined;
    inAppOverride?: boolean | null | undefined;
  }[];
}

export function transformedResult(data: NotificationPrefsResponseData): ResponseData {
  return {
    emailEnabled: data.emailEnabled,
    smsEnabled: data.smsEnabled,
    inAppEnabled: data.inAppEnabled,
    categories: data.categories.map(category => ({
      categoryId: category.categoryId.attributes.value,
      categoryName: category.categoryName,
      categoryCode: category.categoryCode,
      severity: category.severity,
      description: category.description,
      emailOverride: category.emailOverride,
      smsOverride: category.smsOverride,
      inAppOverride: category.inAppOverride,
    })),
  };
}
