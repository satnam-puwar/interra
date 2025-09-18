import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NotificationService } from './notifications';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('NotificationService', () => {
  let notificationRepository: any;
  let userRepository: any;
  let service: NotificationService;
  let userId: UUID;

  beforeEach(() => {
    notificationRepository = {
      getUserNotificationCategoryPrefs: vi.fn(),
      getUserNotificationGlobalPrefs: vi.fn(),
      saveUserNotificationGlobalPrefs: vi.fn(),
      saveUserNotificationCategoryPrefs: vi.fn(),
    };
    userRepository = {
      getById: vi.fn(),
    };
    service = new NotificationService(notificationRepository, userRepository);
    userId = new UUID();
  });

  it('returns null if user does not exist', async () => {
    userRepository.getById.mockResolvedValue(null);
    const result = await service.getNotificationPreferences(userId);
    expect(result).toBeNull();
  });

  it('returns preferences if user and prefs exist', async () => {
    const user = { attributes: { email: 'test@example.com', phoneNumber: '+1234567890' } };
    const globalPrefs = {
      userId: userId.attributes.value,
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      phoneVerified: true,
      emailVerified: true,
      createdAt: new Date('2025-09-18T00:00:00.000Z'),
      updatedAt: new Date('2025-09-18T00:00:00.000Z'),
    };
    const categoryPrefs = [
      {
        categoryId: 'cat-1',
        categoryName: 'General',
        categoryCode: 'general',
        severity: 'info',
        description: 'General notifications',
        emailOverride: true,
        smsOverride: false,
        inAppOverride: null,
        createdAt: new Date('2025-09-18T00:00:00.000Z'),
        updatedAt: new Date('2025-09-18T00:00:00.000Z'),
      },
    ];
    userRepository.getById.mockResolvedValue(user);
    notificationRepository.getUserNotificationCategoryPrefs.mockResolvedValue(categoryPrefs);
    notificationRepository.getUserNotificationGlobalPrefs.mockResolvedValue(globalPrefs);
    const result = await service.getNotificationPreferences(userId);
    expect(result).toMatchObject({
      ...globalPrefs,
      categories: categoryPrefs,
      primaryEmail: 'test@example.com',
      primaryPhoneNumber: '+1234567890',
    });
  });

  it('returns null if global or category prefs are missing', async () => {
    userRepository.getById.mockResolvedValue({ attributes: {} });
    notificationRepository.getUserNotificationCategoryPrefs.mockResolvedValue(null);
    notificationRepository.getUserNotificationGlobalPrefs.mockResolvedValue(null);
    const result = await service.getNotificationPreferences(userId);
    expect(result).toBeNull();
  });

  it('updates preferences and returns updated preferences', async () => {
    const data = {
      userId: userId.attributes.value,
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      phoneVerified: true,
      emailVerified: true,
      createdAt: new Date('2025-09-18T00:00:00.000Z'),
      updatedAt: new Date('2025-09-18T00:00:00.000Z'),
      categories: [
        {
          categoryId: 'cat-1',
          categoryName: 'General',
          categoryCode: 'general',
          severity: 'info',
          description: 'General notifications',
          emailOverride: true,
          smsOverride: false,
          inAppOverride: null,
          createdAt: new Date('2025-09-18T00:00:00.000Z'),
          updatedAt: new Date('2025-09-18T00:00:00.000Z'),
        },
      ],
      primaryEmail: 'test@example.com',
      primaryPhoneNumber: '+1234567890',
    };
    notificationRepository.saveUserNotificationGlobalPrefs.mockResolvedValue(undefined);
    notificationRepository.saveUserNotificationCategoryPrefs.mockResolvedValue(undefined);
    // After update, getNotificationPreferences will be called and should return the updated data
    const getPrefsMock = vi.fn().mockResolvedValue(data);
    service.getNotificationPreferences = getPrefsMock;
    const result = await service.updateNotificationPreferences(data as any, userId);
    expect(getPrefsMock).toHaveBeenCalledWith(userId);
    expect(result).toEqual(data);
  });

  it('returns null if update throws', async () => {
    notificationRepository.saveUserNotificationGlobalPrefs.mockRejectedValue(new Error('fail'));
    const data = {
      userId: userId.attributes.value,
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      phoneVerified: true,
      emailVerified: true,
      createdAt: new Date('2025-09-18T00:00:00.000Z'),
      updatedAt: new Date('2025-09-18T00:00:00.000Z'),
      categories: [],
      primaryEmail: 'test@example.com',
      primaryPhoneNumber: '+1234567890',
    };
    const result = await service.updateNotificationPreferences(data as any, userId);
    expect(result).toBeNull();
  });
});
