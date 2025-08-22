import type { UUID } from '@intterra/shared-domain/value-objects';
import type { NotificationSetting } from '../entities/notification-setting';

export interface INotificationSettingsRepository {
  getByUserId(userId: UUID, page?: number, perPage?: number): Promise<NotificationSetting[]>;
  save(setting: NotificationSetting): Promise<NotificationSetting>;
  delete(id: UUID, userId: UUID): Promise<void>;
  getById(id: UUID): Promise<NotificationSetting | null>;
}
