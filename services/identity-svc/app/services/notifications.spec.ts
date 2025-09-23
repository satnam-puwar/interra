import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NotificationService } from './notifications';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('NotificationService', () => {
  let notificationRepository: any;
  let userRepository: any;
  let authz: any;
  let service: NotificationService;
  let userId: UUID;
  let principal: any;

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
    authz = {
      enforceOrThrow: vi.fn(),
    };
    service = new NotificationService(notificationRepository, userRepository, authz);
    userId = new UUID();
    principal = { userId, authenticated: true, tenantId: new UUID(), roles: [] };
  });

  it('returns preferences if global and category prefs exist', async () => {
    const globalPrefs = {
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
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
    notificationRepository.getUserNotificationCategoryPrefs.mockResolvedValue(categoryPrefs);
    notificationRepository.getUserNotificationGlobalPrefs.mockResolvedValue(globalPrefs);
    authz.enforceOrThrow.mockResolvedValue(undefined);
    const result = await service.getNotificationPreferences(principal);
    expect(result).toEqual({
      ...globalPrefs,
      categories: categoryPrefs,
    });
  });

  it('returns null if globalPrefs is null', async () => {
    notificationRepository.getUserNotificationCategoryPrefs.mockResolvedValue([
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
    ]);
    notificationRepository.getUserNotificationGlobalPrefs.mockResolvedValue(null);
    authz.enforceOrThrow.mockResolvedValue(undefined);
    const result = await service.getNotificationPreferences(principal);
    expect(result).toBeNull();
  });

  it('returns null if categoryPrefs is null', async () => {
    notificationRepository.getUserNotificationCategoryPrefs.mockResolvedValue(null);
    notificationRepository.getUserNotificationGlobalPrefs.mockResolvedValue({
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
    });
    authz.enforceOrThrow.mockResolvedValue(undefined);
    const result = await service.getNotificationPreferences(principal);
    expect(result).toBeNull();
  });

  it('returns null if categoryPrefs is empty', async () => {
    notificationRepository.getUserNotificationCategoryPrefs.mockResolvedValue([]);
    notificationRepository.getUserNotificationGlobalPrefs.mockResolvedValue({
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
    });
    authz.enforceOrThrow.mockResolvedValue(undefined);
    const result = await service.getNotificationPreferences(principal);
    expect(result).toBeNull();
  });

  it('updates preferences and returns updated preferences', async () => {
    const data = {
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      categories: [
        {
          categoryId: 'cat-1',
          emailOverride: true,
          smsOverride: false,
          inAppOverride: null,
        },
      ],
    };
    const updatedPrefs = {
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      categories: [
        {
          categoryId: 'cat-1',
          emailOverride: true,
          smsOverride: false,
          inAppOverride: null,
          categoryName: 'General',
          categoryCode: 'general',
          severity: 'info',
          description: 'General notifications',
        },
      ],
    };
    userRepository.getById.mockResolvedValue({
      attributes: { email: 'test@example.com', phoneNumber: '+1234567890' },
    });
    notificationRepository.saveUserNotificationGlobalPrefs.mockResolvedValue({
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
    });
    notificationRepository.saveUserNotificationCategoryPrefs.mockResolvedValue({
      ...updatedPrefs.categories[0],
    });
    authz.enforceOrThrow.mockResolvedValue(undefined);
    const result = await service.updateNotificationPreferences(data as any, principal);
    expect(result).toEqual(updatedPrefs);
  });

  it('returns null if update throws', async () => {
    notificationRepository.saveUserNotificationGlobalPrefs.mockRejectedValue(new Error('fail'));
    authz.enforceOrThrow.mockResolvedValue(undefined);
    const data = {
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      categories: [],
    };
    const result = await service.updateNotificationPreferences(data as any, principal);
    expect(result).toBeNull();
  });
});
