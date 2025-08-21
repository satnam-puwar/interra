import type { UUID } from '@intterra/shared-domain/value-objects';
import type { NotificationSetting } from '../entities/notification-setting';

export interface INotificationSettingsRepository {
  getByUserId(userId: UUID): Promise<NotificationSetting[]>;
  save(setting: NotificationSetting): Promise<NotificationSetting>;
  delete(id: UUID): Promise<void>;
  getById(id: UUID): Promise<NotificationSetting | null>;
}
