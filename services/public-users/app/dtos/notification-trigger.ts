import type { NotificationTrigger } from '@domain/entities/notification-trigger';

export interface NotificationTriggerDTO {
  id: string;
  name: string;
}

export function transformNotificationTriggerToDTO(
  trigger: NotificationTrigger,
): NotificationTriggerDTO {
  return {
    id: trigger.id.attributes.value,
    name: trigger.name,
  };
}
