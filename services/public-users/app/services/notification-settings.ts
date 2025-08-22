import type { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import { NotificationSetting } from '@domain/entities/notification-setting';
import type { INotificationSettingsService } from '@domain/interfaces/notification-settings-service.interface';
import type { INotificationSettingsRepository } from '@domain/interfaces/notification-settings-repo.interface';

export class NotificationSettingsService implements INotificationSettingsService {
  constructor(private readonly notificationSettingsRepo: INotificationSettingsRepository) {}

  async getUserNotificationSettings(userId: UUID): Promise<NotificationSetting[]> {
    return this.notificationSettingsRepo.getByUserId(userId);
  }

  async updateNotificationSetting(
    id: UUID,
    enabled: boolean,
    userId: UUID,
  ): Promise<NotificationSetting> {
    const setting = await this.notificationSettingsRepo.getById(id);
    if (!setting) {
      throw new NotFoundError(`Notification setting with ID ${id.attributes.value} not found`);
    }

    if (setting.userId.attributes.value !== userId.attributes.value) {
      throw new NotFoundError(
        `Notification setting with ID ${id.attributes.value} does not belong to user ${userId.attributes.value}`,
      );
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
    triggerId: UUID,
  ): Promise<NotificationSetting> {
    const setting = NotificationSetting.create(
      {
        userId,
        methodId,
        triggerId,
        enabled: true,
      },
      userId, // Using userId as createdBy for now
    );

    return this.notificationSettingsRepo.save(setting);
  }

  async deleteNotificationSetting(id: UUID, userId: UUID): Promise<void> {
    await this.notificationSettingsRepo.delete(id, userId);
  }
}
