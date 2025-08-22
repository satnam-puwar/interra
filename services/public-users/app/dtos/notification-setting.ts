import type { NotificationSetting } from '@domain/entities/notification-setting';
import type { NotificationMethodDTO } from './notification-method';
import type { NotificationTriggerDTO } from './notification-trigger';

export interface NotificationSettingDTO {
  id: string;
  userId: string;
  methodId: string;
  triggerId: string;
  enabled: boolean;
  method: NotificationMethodDTO | undefined; // relation to notification method
  trigger: NotificationTriggerDTO | undefined; // relation to notification trigger
  createdAt: string;
  updatedAt: string;
}

export function transformNotificationSettingToDTO(
  setting: NotificationSetting,
): NotificationSettingDTO {
  return {
    id: setting.id.attributes.value,
    userId: setting.userId.attributes.value,
    methodId: setting.methodId.attributes.value,
    triggerId: setting.triggerId.attributes.value,
    enabled: setting.enabled,
    method: setting.method
      ? {
          id: setting.method.id.attributes.value,
          name: setting.method.name,
        }
      : undefined,
    trigger: setting.trigger
      ? {
          id: setting.trigger.id.attributes.value,
          name: setting.trigger.name,
        }
      : undefined,
    createdAt: setting.createdAt.toISOString(),
    updatedAt: setting.updatedAt.toISOString(),
  };
}
