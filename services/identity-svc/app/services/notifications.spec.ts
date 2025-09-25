import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NotificationService } from './notifications';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('NotificationService', () => {
  let notificationRepository: any;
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
    authz = {
      enforceOrThrow: vi.fn(),
    };
    service = new NotificationService(notificationRepository, authz);
    userId = new UUID('123e4567-e89b-12d3-a456-426614174000');
    principal = { userId, authenticated: true, tenantId: new UUID(), roles: [] };
  });

  it('returns preferences if global and category prefs exist', async () => {
    // Arrange: global prefs and category prefs (categoryId as UUID object)
    const globalPrefs = {
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
    };
    const categoryPrefs = [
      {
        categoryId: userId, // UUID object for output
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
    // Act
    const result = await service.getNotificationPreferences(userId, principal);
    // Assert
    expect(result).not.toBeNull();
    expect(result).toEqual({
      ...globalPrefs,
      categories: categoryPrefs,
    });
    // Ensure output categoryId is UUID object
    if (result) {
      expect(result.categories[0].categoryId).toBeInstanceOf(UUID);
    }
  });

  it('returns null if globalPrefs is null', async () => {
    notificationRepository.getUserNotificationCategoryPrefs.mockResolvedValue([
      {
        categoryId: userId,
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
    const result = await service.getNotificationPreferences(userId, principal);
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
    const result = await service.getNotificationPreferences(userId, principal);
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
    const result = await service.getNotificationPreferences(userId, principal);
    expect(result).toBeNull();
  });

  it('updates preferences and returns updated preferences', async () => {
    // Arrange: input uses string UUIDs, output uses UUID objects
    const uuidCat1 = new UUID('123e4567-e89b-12d3-a456-426614174111');
    const data = {
      userId: userId.attributes.value, // string
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      categories: [
        {
          categoryId: uuidCat1.attributes.value, // string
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
          categoryId: uuidCat1, // UUID object for output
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
    notificationRepository.saveUserNotificationGlobalPrefs.mockResolvedValue({
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
    });
    notificationRepository.saveUserNotificationCategoryPrefs.mockImplementation((pref: any) => {
      // Accepts string or UUID, always returns UUID object for output
      const id = typeof pref.categoryId === 'string' ? new UUID(pref.categoryId) : pref.categoryId;
      return {
        categoryId: id,
        emailOverride: pref.emailOverride,
        smsOverride: pref.smsOverride,
        inAppOverride: pref.inAppOverride,
        categoryName: 'General',
        categoryCode: 'general',
        severity: 'info',
        description: 'General notifications',
      };
    });
    authz.enforceOrThrow.mockResolvedValue(undefined);
    // Act
    const result = await service.updateNotificationPreferences(data as any, principal);
    // Assert
    expect(result).not.toBeNull();
    expect(result).toEqual(updatedPrefs);
    if (result) {
      expect(result.categories[0].categoryId).toBeInstanceOf(UUID);
    }
  });

  it('returns null if update throws', async () => {
    notificationRepository.saveUserNotificationGlobalPrefs.mockRejectedValue(new Error('fail'));
    authz.enforceOrThrow.mockResolvedValue(undefined);
    const data = {
      userId: userId.attributes.value,
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      categories: [],
    };
    const result = await service.updateNotificationPreferences(data as any, principal);
    expect(result).toBeNull();
  });
});
