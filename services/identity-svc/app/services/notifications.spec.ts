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

  it('returns preferences if user and prefs exist', async () => {
    const user = { attributes: { email: 'test@example.com', phoneNumber: '+1234567890' } };
    const globalPrefs = {
      userId: userId.attributes.value,
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      updatedAt: new Date('2025-09-18T00:00:00.000Z'),
      createdAt: new Date('2025-09-18T00:00:00.000Z'),
      phoneVerified: true,
      emailVerified: true,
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
      },
    ];
    userRepository.getById.mockResolvedValue(user);
    notificationRepository.getUserNotificationCategoryPrefs.mockResolvedValue(categoryPrefs);
    notificationRepository.getUserNotificationGlobalPrefs.mockResolvedValue(globalPrefs);
    const result = await service.getNotificationPreferences(userId);
    expect(result).toEqual({
      ...globalPrefs,
      categories: categoryPrefs,
      primaryEmail: 'test@example.com',
      primaryPhoneNumber: '+1234567890',
    });
  });

  it('returns null if user not found', async () => {
    userRepository.getById.mockResolvedValue(null);
    const result = await service.getNotificationPreferences(userId);
    expect(result).toBeNull();
  });

  it('returns null if prefs missing', async () => {
    userRepository.getById.mockResolvedValue({
      attributes: { email: 'a@b.com', phoneNumber: null },
    });
    notificationRepository.getUserNotificationCategoryPrefs.mockResolvedValue(null);
    notificationRepository.getUserNotificationGlobalPrefs.mockResolvedValue(null);
    const result = await service.getNotificationPreferences(userId);
    expect(result).toBeNull();
  });

  it('updates preferences and returns updated preferences', async () => {
    const data = {
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      phoneVerified: true,
      emailVerified: true,
      categories: [
        {
          categoryId: 'cat-1',
          emailOverride: true,
          smsOverride: false,
          inAppOverride: null,
        },
      ],
      primaryEmail: 'test@example.com',
      primaryPhoneNumber: '+1234567890',
    };
    const updatedPrefs = {
      ...data,
      categories: [
        {
          ...data.categories[0],
          categoryName: 'General',
          categoryCode: 'general',
          severity: 'info',
          description: 'General notifications',
        },
      ],
    };
    service.getNotificationPreferences = vi.fn().mockResolvedValue(updatedPrefs);
    notificationRepository.saveUserNotificationGlobalPrefs.mockResolvedValue(undefined);
    notificationRepository.saveUserNotificationCategoryPrefs.mockResolvedValue(undefined);
    const result = await service.updateNotificationPreferences(data as any, userId);
    expect(result).toEqual(updatedPrefs);
  });

  it('returns null if update throws', async () => {
    notificationRepository.saveUserNotificationGlobalPrefs.mockRejectedValue(new Error('fail'));
    const data = {
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      phoneVerified: true,
      emailVerified: true,
      categories: [],
      primaryEmail: 'test@example.com',
      primaryPhoneNumber: '+1234567890',
    };
    const result = await service.updateNotificationPreferences(data as any, userId);
    expect(result).toBeNull();
  });
});
