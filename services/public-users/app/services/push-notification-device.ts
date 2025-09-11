import type { IPushNotificationDevicesRepository } from '@domain/interfaces/push-notification-devices-repo.interface';
import type { IPushNotificationDeviceService } from '@domain/interfaces/push-notification-devices-service.interface';
import { PushNotificationDevice } from '@domain/entities/push-notification-device';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { ForbiddenError, NotFoundError } from '@intterra/errors';
import type { INotificationSettingsRepository } from '@domain/interfaces/notification-settings-repo.interface';

export class PushNotificationDeviceServiceImpl implements IPushNotificationDeviceService {
  constructor(
    private readonly repository: IPushNotificationDevicesRepository,
    private readonly notificationSettingsRepository?: INotificationSettingsRepository,
  ) {}

  async registerDevice(
    userId: UUID,
    settingId: UUID,
    deviceId: string,
    platform: string,
  ): Promise<PushNotificationDevice> {
    // First verify the notification setting belongs to this user

    if (
      this.notificationSettingsRepository != null ||
      this.notificationSettingsRepository != undefined
    ) {
      const setting = await this.notificationSettingsRepository.getById(settingId);
      if (!setting) {
        throw new NotFoundError('Notification setting not found');
      }

      if (!setting.userId.equals(userId)) {
        return Promise.reject(new ForbiddenError('Notification setting does not belong to user'));
      }
    }

    const existing = await this.repository.findByUserAndDeviceId(userId, deviceId);
    if (existing) {
      // Reactivate if disabled
      if (!existing.attributes.enabled) {
        const updated = new PushNotificationDevice(
          {
            ...existing.attributes,
            enabled: true,
          },
          existing,
        );
        return this.repository.save(updated);
      }
      return existing;
    }
    const device = new PushNotificationDevice({
      userId,
      settingId,
      deviceId,
      platform,
      enabled: true,
      registeredAt: new Date(),
    });

    return this.repository.save(device);
  }

  async enableDevice(userId: UUID, deviceId: string): Promise<PushNotificationDevice | null> {
    const device = await this.repository.findByUserAndDeviceId(userId, deviceId);
    if (!device) return null;

    // Verify device ownership
    if (!device.attributes.userId.equals(userId)) {
      throw new ForbiddenError(`Device ${deviceId} does not belong to user`);
    }
    // Enable if currently disabled
    if (!device.attributes.enabled) {
      const updated = new PushNotificationDevice({ ...device.attributes, enabled: true }, device);
      return this.repository.save(updated);
    }
    return device;
  }

  async disableDevice(userId: UUID, deviceId: string): Promise<PushNotificationDevice | null> {
    const device = await this.repository.findByUserAndDeviceId(userId, deviceId);
    if (!device) return null;

    if (!device.attributes.userId.equals(userId)) {
      throw new ForbiddenError(`Device ${deviceId} does not belong to user`);
    }

    if (device.attributes.enabled) {
      const updated = new PushNotificationDevice({ ...device.attributes, enabled: false }, device);
      return this.repository.save(updated);
    }

    return device;
  }

  async getDevicesForUser(userId: UUID): Promise<PushNotificationDevice[]> {
    return this.repository.findByUserId(userId);
  }

  async removeDeviceById(id: UUID): Promise<void> {
    return this.repository.deleteById(id);
  }

  async removeDeviceByDeviceId(userId: UUID, deviceId: string): Promise<void> {
    return this.repository.deleteByDeviceId(userId, deviceId);
  }
}
