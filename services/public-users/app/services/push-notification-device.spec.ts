import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PushNotificationDeviceServiceImpl } from './push-notification-device';
import { PushNotificationDevice } from '@domain/entities/push-notification-device';
import { UUID } from '@intterra/shared-domain/value-objects';
import { ForbiddenError } from '@intterra/errors';

describe('PushNotificationDeviceServiceImpl', () => {
  let repo: any;
  let service: PushNotificationDeviceServiceImpl;
  let userId: UUID;
  let settingId: UUID;
  let deviceId: string;
  let platform: string;
  let device: PushNotificationDevice;
  let setting: any;
  let id: UUID;

  beforeEach(() => {
    repo = {
      findByUserAndDeviceId: vi.fn(),
      save: vi.fn(),
      findByUserId: vi.fn(),
      deleteById: vi.fn(),
      deleteByDeviceId: vi.fn(),
    };
    setting = {
      getByUserId: vi.fn(),
      save: vi.fn(),
      delete: vi.fn(),
      getById: vi.fn(),
    };
    service = new PushNotificationDeviceServiceImpl(repo, setting);
    id = new UUID('550e8400-e29b-41d4-a716-446655440002');
    userId = new UUID('550e8400-e29b-41d4-a716-446655440000');
    settingId = new UUID('550e8400-e29b-41d4-a716-446655440001');
    deviceId = 'device-abc-123';
    platform = 'web';
    device = new PushNotificationDevice({
      userId,
      settingId,
      deviceId,
      platform,
      enabled: true,
      registeredAt: new Date('2025-08-21T10:00:00Z'),
    });
  });

  describe('registerDevice', () => {
    it('registers a new device if not already registered', async () => {
      // Mock notificationSettingsRepository.getById to return a valid setting
      setting.getById.mockResolvedValueOnce({ id: settingId, userId });
      repo.findByUserAndDeviceId.mockResolvedValueOnce(null);
      repo.save.mockResolvedValueOnce(device);
      const result = await service.registerDevice(userId, settingId, deviceId, platform);
      expect(setting.getById).toHaveBeenCalledWith(settingId);
      expect(repo.findByUserAndDeviceId).toHaveBeenCalledWith(userId, deviceId);
      expect(repo.save).toHaveBeenCalled();
      expect(result).toBe(device);
    });

    it('throws ForbiddenError if setting does not belong to user', async () => {
      // Mock notificationSettingsRepository.getById to return a setting with a different userId
      const otherUserId = new UUID('550e8400-e29b-41d4-a716-446655440099');
      setting.getById.mockResolvedValueOnce({ id: settingId, userId: otherUserId });
      await expect(service.registerDevice(userId, settingId, deviceId, platform)).rejects.toThrow(
        ForbiddenError,
      );
    });

    it('returns existing device if already registered and enabled', async () => {
      setting.getById.mockResolvedValueOnce({ id: settingId, userId });
      repo.findByUserAndDeviceId.mockResolvedValueOnce(device);
      const result = await service.registerDevice(userId, settingId, deviceId, platform);
      expect(result).toBe(device);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('reactivates device if found but disabled', async () => {
      setting.getById.mockResolvedValueOnce({ id: settingId, userId });
      const disabledDevice = new PushNotificationDevice({ ...device.attributes, enabled: false });
      repo.findByUserAndDeviceId.mockResolvedValueOnce(disabledDevice);
      repo.save.mockResolvedValueOnce(device);
      const result = await service.registerDevice(userId, settingId, deviceId, platform);
      expect(result).toBe(device);
      expect(repo.save).toHaveBeenCalled();
      expect(repo.save.mock.calls[0][0].attributes.enabled).toBe(true);
    });
  });

  describe('enableDevice', () => {
    it('enables a device if currently disabled', async () => {
      const disabledDevice = new PushNotificationDevice({ ...device.attributes, enabled: false });
      repo.findByUserAndDeviceId.mockResolvedValueOnce(disabledDevice);
      repo.save.mockResolvedValueOnce(device);
      const result = await service.enableDevice(userId, deviceId);
      expect(result).toBe(device);
      expect(repo.save).toHaveBeenCalled();
      expect(repo.save.mock.calls[0][0].attributes.enabled).toBe(true);
    });

    it('returns device if already enabled', async () => {
      repo.findByUserAndDeviceId.mockResolvedValueOnce(device);
      const result = await service.enableDevice(userId, deviceId);
      expect(result).toBe(device);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('returns null if device not found', async () => {
      repo.findByUserAndDeviceId.mockResolvedValueOnce(null);
      const result = await service.enableDevice(userId, deviceId);
      expect(result).toBeNull();
    });

    it('throws ForbiddenError if device does not belong to user', async () => {
      const otherUserId = new UUID('550e8400-e29b-41d4-a716-446655440099');
      const otherDevice = new PushNotificationDevice({ ...device.attributes, userId: otherUserId });
      repo.findByUserAndDeviceId.mockResolvedValueOnce(otherDevice);
      await expect(service.enableDevice(userId, deviceId)).rejects.toThrow(ForbiddenError);
    });
  });

  describe('disableDevice', () => {
    it('disables a device if currently enabled', async () => {
      repo.findByUserAndDeviceId.mockResolvedValueOnce(device);
      const disabledDevice = new PushNotificationDevice({ ...device.attributes, enabled: false });
      repo.save.mockResolvedValueOnce(disabledDevice);
      const result = await service.disableDevice(userId, deviceId);
      expect(result).toBe(disabledDevice);
      expect(repo.save).toHaveBeenCalled();
      expect(repo.save.mock.calls[0][0].attributes.enabled).toBe(false);
    });

    it('returns device if already disabled', async () => {
      const disabledDevice = new PushNotificationDevice({ ...device.attributes, enabled: false });
      repo.findByUserAndDeviceId.mockResolvedValueOnce(disabledDevice);
      const result = await service.disableDevice(userId, deviceId);
      expect(result).toBe(disabledDevice);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('returns null if device not found', async () => {
      repo.findByUserAndDeviceId.mockResolvedValueOnce(null);
      const result = await service.disableDevice(userId, deviceId);
      expect(result).toBeNull();
    });
  });

  describe('getDevicesForUser', () => {
    it('returns devices for a user', async () => {
      repo.findByUserId.mockResolvedValueOnce([device]);
      const result = await service.getDevicesForUser(userId);
      expect(result).toEqual([device]);
      expect(repo.findByUserId).toHaveBeenCalledWith(userId);
    });
  });

  describe('removeDeviceById', () => {
    it('removes a device by id', async () => {
      repo.deleteById.mockResolvedValueOnce(undefined);
      await service.removeDeviceById(id);
      expect(repo.deleteById).toHaveBeenCalledWith(id);
    });
  });

  describe('removeDeviceByDeviceId', () => {
    it('removes a device by deviceId', async () => {
      repo.deleteByDeviceId.mockResolvedValueOnce(undefined);
      await service.removeDeviceByDeviceId(userId, deviceId);
      expect(repo.deleteByDeviceId).toHaveBeenCalledWith(userId, deviceId);
    });
  });
});
