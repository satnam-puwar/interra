import type { UUID } from '@intterra/shared-domain/value-objects';
import type { NotificationSetting } from '../entities/notification-setting';

export interface INotificationSettingsService {
  getUserNotificationSettings(userId: UUID): Promise<NotificationSetting[]>;
  updateNotificationSetting(id: UUID, enabled: boolean): Promise<NotificationSetting>;
  createNotificationSetting(
    userId: UUID,
    methodId: UUID,
    triggerId: UUID,
  ): Promise<NotificationSetting>;
  deleteNotificationSetting(id: UUID): Promise<void>;
}
