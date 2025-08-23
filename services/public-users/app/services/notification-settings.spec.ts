import type { Mocked } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { NotificationSettingsService } from './notification-settings';
import type { INotificationSettingsRepository } from '@domain/interfaces/notification-settings-repo.interface';
import { NotificationSetting } from '@domain/entities/notification-setting';
import { NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';

function mockDependencies(): { repo: Mocked<INotificationSettingsRepository> } {
  const repo: Mocked<INotificationSettingsRepository> = {
    getByUserId: vi.fn<INotificationSettingsRepository['getByUserId']>(),
    getById: vi.fn<INotificationSettingsRepository['getById']>(),
    save: vi.fn<INotificationSettingsRepository['save']>(),
    delete: vi.fn<INotificationSettingsRepository['delete']>(),
  } as unknown as Mocked<INotificationSettingsRepository>;
  return { repo };
}

describe('NotificationSettingsService', () => {
  let dependencies: ReturnType<typeof mockDependencies>;
  let service: NotificationSettingsService;

  const mockSetting = new NotificationSetting(
    {
      userId: new UUID('550e8400-e29b-41d4-a716-446655440000'),
      methodId: new UUID('550e8400-e29b-41d4-a716-446655440001'),
      triggerId: new UUID('550e8400-e29b-41d4-a716-446655440002'),
      enabled: true,
    },
    {
      id: new UUID('550e8400-e29b-41d4-a716-446655440003'),
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: new UUID('550e8400-e29b-41d4-a716-446655440000'),
      updatedBy: new UUID('550e8400-e29b-41d4-a716-446655440000'),
    },
  );

  beforeEach(() => {
    dependencies = mockDependencies();
    service = new NotificationSettingsService(dependencies.repo);
    vi.clearAllMocks();
  });

  describe('getUserNotificationSettings', () => {
    it('should return user notification settings', async () => {
      dependencies.repo.getByUserId.mockResolvedValue([mockSetting]);

      const result = await service.getUserNotificationSettings(mockSetting.userId);
      expect(result).toEqual([mockSetting]);
      expect(dependencies.repo.getByUserId).toHaveBeenCalledWith(mockSetting.userId);
    });
  });

  describe('updateNotificationSetting', () => {
    it('should update enabled state when different', async () => {
      const disabledSetting = new NotificationSetting(
        {
          userId: new UUID('550e8400-e29b-41d4-a716-446655440000'),
          methodId: new UUID('550e8400-e29b-41d4-a716-446655440001'),
          triggerId: new UUID('550e8400-e29b-41d4-a716-446655440002'),
          enabled: false,
        },
        {
          id: new UUID('550e8400-e29b-41d4-a716-446655440003'),
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: new UUID('550e8400-e29b-41d4-a716-446655440000'),
          updatedBy: new UUID('550e8400-e29b-41d4-a716-446655440000'),
        },
      );
      // Object.assign(disabledSetting, mockSetting, { enabled: false });

      dependencies.repo.getById.mockResolvedValue(disabledSetting);
      dependencies.repo.save.mockImplementation(async s => Promise.resolve(s));

      const result = await service.updateNotificationSetting(
        disabledSetting.id,
        true,
        mockSetting.userId,
      );

      expect(result.enabled).toBe(true);
      expect(dependencies.repo.save).toHaveBeenCalledWith(disabledSetting);
    });

    it('should return existing setting when enabled is unchanged', async () => {
      // Ensure repo.getById returns exactly mockSetting
      dependencies.repo.getById.mockResolvedValue(mockSetting);

      const result = await service.updateNotificationSetting(
        mockSetting.id,
        mockSetting.enabled, // same value
        new UUID('550e8400-e29b-41d4-a716-446655440000'),
      );

      expect(result).toBe(mockSetting); // should return the same instance
      expect(dependencies.repo.save).not.toHaveBeenCalled();
    });

    it('should throw NotFoundError if setting does not exist', async () => {
      dependencies.repo.getById.mockResolvedValue(null);

      await expect(
        service.updateNotificationSetting(
          new UUID(),
          true,
          new UUID('550e8400-e29b-41d4-a716-446655440000'),
        ),
      ).rejects.toThrow(NotFoundError);
    });
  });

  describe('createNotificationSetting', () => {
    it('should create and save new notification setting', async () => {
      dependencies.repo.save.mockImplementation(async s => Promise.resolve(s));

      const userId = new UUID('550e8400-e29b-41d4-a716-446655440010');
      const methodId = new UUID('550e8400-e29b-41d4-a716-446655440011');
      const triggerId = new UUID('550e8400-e29b-41d4-a716-446655440012');

      const result = await service.createNotificationSetting(userId, methodId, triggerId);

      expect(result.userId).toEqual(userId);
      expect(result.methodId).toEqual(methodId);
      expect(result.triggerId).toEqual(triggerId);
      expect(result.enabled).toBe(true);
      expect(dependencies.repo.save).toHaveBeenCalled();
    });
  });

  describe('deleteNotificationSetting', () => {
    it('should call repo.delete with correct id', async () => {
      const id = new UUID('550e8400-e29b-41d4-a716-446655440099');

      await service.deleteNotificationSetting(id, new UUID('550e8400-e29b-41d4-a716-446655440000'));

      expect(dependencies.repo.delete).toHaveBeenCalledWith(
        id,
        new UUID('550e8400-e29b-41d4-a716-446655440000'),
      );
    });
  });
});
