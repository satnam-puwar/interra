import type { PgPushNotificationDevicesRepository } from '@infrastructure/repositories/pg-push-notification-device-repo';
import type { IPushNotificationDeviceService } from '@domain/interfaces/push-notification-devices-service.interface';
import { PushNotificationDevice } from '@domain/entities/push-notification-device';
import { UUID } from '@intterra/shared-domain/value-objects';

export class PushNotificationDeviceServiceImpl implements IPushNotificationDeviceService {
  constructor(
    private readonly repository: PgPushNotificationDevicesRepository,
  ) {}

  async registerDevice(
    userId: UUID,
    settingId: UUID,
    deviceId: string,
  ): Promise<PushNotificationDevice> {
    // Check if already registered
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

    // Otherwise, register new
    const device = new PushNotificationDevice(
      {
        userId,
        settingId,
        deviceId,
        enabled: true,
        registeredAt: new Date(),
      },
      {
        id: new UUID(), // generate new id
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: userId,
        updatedBy: userId,
      },
    );

    return this.repository.save(device);
  }

  async enableDevice(userId: UUID, deviceId: string): Promise<PushNotificationDevice | null> {
    const device = await this.repository.findByUserAndDeviceId(userId, deviceId);
    if (!device) return null;

    // Verify device ownership
    if(!device.attributes.userId.equals(userId)) {
      throw new Error(`Device ${deviceId} does not belong to user`);
    }
    // Enable if currently disabled
    if (!device.attributes.enabled) {
      const updated = new PushNotificationDevice(
        { ...device.attributes, enabled: true },
        device,
      );
      return this.repository.save(updated);
    }
    return device;
  }

  async disableDevice(userId: UUID, deviceId: string): Promise<PushNotificationDevice | null> {
    const device = await this.repository.findByUserAndDeviceId(userId, deviceId);
    if (!device) return null;

    if (device.attributes.enabled) {
      const updated = new PushNotificationDevice(
        { ...device.attributes, enabled: false },
        device,
      );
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
