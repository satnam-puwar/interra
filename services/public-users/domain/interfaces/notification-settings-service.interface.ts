import type { UUID } from '@intterra/shared-domain/value-objects';
import type { NotificationSetting } from '../entities/notification-setting';

export interface INotificationSettingsService {
  getUserNotificationSettings(userId: UUID): Promise<NotificationSetting[]>;
  updateNotificationSetting(id: UUID, enabled: boolean, userId: UUID): Promise<NotificationSetting>;
  createNotificationSetting(
    userId: UUID,
    methodId: UUID,
    triggerId: UUID,
  ): Promise<NotificationSetting>;
  deleteNotificationSetting(id: UUID, userId: UUID): Promise<void>;
}
