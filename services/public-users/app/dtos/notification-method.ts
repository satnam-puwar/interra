import type { NotificationMethod } from '@domain/entities/notification-method';

export interface NotificationMethodDTO {
  id: string;
  name: string;
}

export function transformNotificationMethodToDTO(
  method: NotificationMethod,
): NotificationMethodDTO {
  return {
    id: method.id.attributes.value,
    name: method.name,
  };
}
