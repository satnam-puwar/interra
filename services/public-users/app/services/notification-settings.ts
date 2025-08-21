import type { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import { NotificationSetting } from '@domain/entities/notification-setting';
import type { INotificationSettingsService } from '@domain/interfaces/notification-settings-service';
import type { INotificationSettingsRepository } from '@domain/interfaces/notification-settings-repo';

export class NotificationSettingsService implements INotificationSettingsService {
  constructor(
    private readonly notificationSettingsRepo: INotificationSettingsRepository
  ) {}

  async getUserNotificationSettings(userId: UUID): Promise<NotificationSetting[]> {
    return this.notificationSettingsRepo.getByUserId(userId);
  }

  async updateNotificationSetting(id: UUID, enabled: boolean): Promise<NotificationSetting> {
    const setting = await this.notificationSettingsRepo.getById(id);
    if (!setting) {
      throw new NotFoundError(`Notification setting with ID ${id.attributes.value} not found`);
    }

    if (setting.enabled !== enabled) {
      setting.toggleEnabled();
      return this.notificationSettingsRepo.save(setting);
    }

    return setting;
  }

  async createNotificationSetting(
    userId: UUID,
    methodId: UUID,
    triggerId: UUID
  ): Promise<NotificationSetting> {
    const setting = NotificationSetting.create(
      {
        userId,
        methodId,
        triggerId,
        enabled: true,
      },
      userId // Using userId as createdBy for now
    );

    return this.notificationSettingsRepo.save(setting);
  }

  async deleteNotificationSetting(id: UUID): Promise<void> {
    await this.notificationSettingsRepo.delete(id);
  }
}
