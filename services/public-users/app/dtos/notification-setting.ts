import { NotificationSetting } from "@domain/entities/notification-setting";

export interface NotificationSettingDTO {
    id: string;
    userId: string;
    methodId: string;
    triggerId: string;
    enabled: boolean;
    createdAt: string;
    updatedAt: string;
  }
  
  export function transformNotificationSettingToDTO(setting: NotificationSetting): NotificationSettingDTO {
    return {
      id: setting.id.attributes.value,
      userId: setting.userId.attributes.value,
      methodId: setting.methodId.attributes.value,
      triggerId: setting.triggerId.attributes.value,
      enabled: setting.enabled,
      createdAt: setting.createdAt.toISOString(),
      updatedAt: setting.updatedAt.toISOString(),
    };
  }
  