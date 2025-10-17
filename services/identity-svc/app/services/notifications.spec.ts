import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NotificationService } from './notifications';
import { UUID } from '@intterra/shared-domain/value-objects';

function createPrincipal(userId?: UUID): { authenticated: boolean; userId: UUID; tenantId: UUID } {
  return {
    authenticated: true,
    userId: userId ?? new UUID(),
    tenantId: new UUID(),
  };
}

describe('NotificationService', () => {
  let notificationRepo: any;
  let authz: any;
  let service: NotificationService;
  let userId: UUID;
  let principal: any;

  beforeEach(() => {
    userId = new UUID();
    principal = createPrincipal(userId);
    notificationRepo = {
      getUserNotificationCategoryPrefs: vi.fn(),
      getUserNotificationGlobalPrefs: vi.fn(),
      saveUserNotificationGlobalPrefs: vi.fn(),
      saveUserNotificationCategoryPrefs: vi.fn(),
    };
    authz = { enforceOrThrow: vi.fn().mockResolvedValue(undefined) };
    service = new NotificationService(notificationRepo, authz);
  });

  it('returns preferences if global and category prefs exist', async () => {
    notificationRepo.getUserNotificationCategoryPrefs.mockResolvedValue([
      {
        categoryId: new UUID(),
        categoryName: 'General',
        categoryCode: 'general',
        severity: 'info',
        description: 'General notifications',
        emailOverride: true,
        smsOverride: false,
        inAppOverride: null,
      },
    ]);
    notificationRepo.getUserNotificationGlobalPrefs.mockResolvedValue({
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
    });
    const result = await service.getNotificationPreferences(userId, principal);
    expect(result).toEqual({
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      categories: [
        expect.objectContaining({
          categoryName: 'General',
          categoryCode: 'general',
        }),
      ],
    });
    expect(authz.enforceOrThrow).toHaveBeenCalled();
  });

  it('returns null if global or category prefs missing', async () => {
    notificationRepo.getUserNotificationCategoryPrefs.mockResolvedValue(null);
    notificationRepo.getUserNotificationGlobalPrefs.mockResolvedValue({
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
    });
    const result = await service.getNotificationPreferences(userId, principal);
    expect(result).toBeNull();

    notificationRepo.getUserNotificationCategoryPrefs.mockResolvedValue([]);
    const result2 = await service.getNotificationPreferences(userId, principal);
    expect(result2).toBeNull();

    notificationRepo.getUserNotificationCategoryPrefs.mockResolvedValue([
      {
        categoryId: new UUID(),
        categoryName: 'General',
        categoryCode: 'general',
        severity: 'info',
        description: 'General notifications',
        emailOverride: true,
        smsOverride: false,
        inAppOverride: null,
      },
    ]);
    notificationRepo.getUserNotificationGlobalPrefs.mockResolvedValue(null);
    const result3 = await service.getNotificationPreferences(userId, principal);
    expect(result3).toBeNull();
  });

  it('calls authz.enforceOrThrow for getNotificationPreferences', async () => {
    await service.getNotificationPreferences(userId, principal);
    expect(authz.enforceOrThrow).toHaveBeenCalledWith(
      principal,
      'notification-preferences:read',
      expect.objectContaining({ kind: 'notification-preferences' }),
    );
  });

  it('updates preferences and returns merged result', async () => {
    const data = {
      userId,
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      categories: [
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
      ],
    };
    notificationRepo.saveUserNotificationGlobalPrefs.mockResolvedValue({
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
    });
    notificationRepo.saveUserNotificationCategoryPrefs.mockResolvedValue({
      categoryId: new UUID(userId.attributes.value),
      categoryName: 'General',
      categoryCode: 'general',
      severity: 'info',
      description: 'General notifications',
      emailOverride: true,
      smsOverride: false,
      inAppOverride: null,
    });
    const result = await service.updateNotificationPreferences(data, principal);
    expect(result).toEqual({
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      categories: [
        expect.objectContaining({
          categoryName: 'General',
          categoryCode: 'general',
        }),
      ],
    });
    expect(authz.enforceOrThrow).toHaveBeenCalledWith(
      principal,
      'notification-preferences:update',
      expect.objectContaining({ kind: 'notification-preferences' }),
    );
  });

  it('returns null if update fails', async () => {
    const data = {
      userId,
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      categories: [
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
      ],
    };
    notificationRepo.saveUserNotificationGlobalPrefs.mockResolvedValue(null);
    const result = await service.updateNotificationPreferences(data, principal);
    expect(result).toBeNull();
  });

  it('returns null if update throws', async () => {
    const data = {
      userId,
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      categories: [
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
      ],
    };
    notificationRepo.saveUserNotificationGlobalPrefs.mockImplementation(() => {
      throw new Error('fail');
    });
    const result = await service.updateNotificationPreferences(data, principal);
    expect(result).toBeNull();
  });

  it('handles userId as string in updateNotificationPreferences', async () => {
    const userIdString = new UUID().attributes.value;
    const categoryIdUuid = new UUID();
    const data = {
      userId: userIdString as any, // String instead of UUID to test the branch
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      categories: [
        {
          categoryId: categoryIdUuid,
          categoryName: 'General',
          categoryCode: 'general',
          severity: 'info',
          description: 'General notifications',
          emailOverride: true,
          smsOverride: false,
          inAppOverride: null,
        },
      ],
    };
    notificationRepo.saveUserNotificationGlobalPrefs.mockResolvedValue({
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
    });
    notificationRepo.saveUserNotificationCategoryPrefs.mockResolvedValue({
      categoryId: categoryIdUuid,
      categoryName: 'General',
      categoryCode: 'general',
      severity: 'info',
      description: 'General notifications',
      emailOverride: true,
      smsOverride: false,
      inAppOverride: null,
    });
    const result = await service.updateNotificationPreferences(data, principal);
    expect(result).toBeDefined();
    expect(notificationRepo.saveUserNotificationGlobalPrefs).toHaveBeenCalled();
  });

  it('handles categoryId as string in updateNotificationPreferences', async () => {
    const categoryIdString = new UUID().attributes.value;
    const data = {
      userId,
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      categories: [
        {
          categoryId: categoryIdString as any, // String instead of UUID to test the branch
          categoryName: 'General',
          categoryCode: 'general',
          severity: 'info',
          description: 'General notifications',
          emailOverride: true,
          smsOverride: false,
          inAppOverride: null,
        },
      ],
    };
    notificationRepo.saveUserNotificationGlobalPrefs.mockResolvedValue({
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
    });
    notificationRepo.saveUserNotificationCategoryPrefs.mockResolvedValue({
      categoryId: new UUID(categoryIdString),
      categoryName: 'General',
      categoryCode: 'general',
      severity: 'info',
      description: 'General notifications',
      emailOverride: true,
      smsOverride: false,
      inAppOverride: null,
    });
    const result = await service.updateNotificationPreferences(data, principal);
    expect(result).toBeDefined();
    expect(notificationRepo.saveUserNotificationCategoryPrefs).toHaveBeenCalled();
  });

  it('handles error in category preferences save', async () => {
    const data = {
      userId,
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      categories: [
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
      ],
    };
    notificationRepo.saveUserNotificationGlobalPrefs.mockResolvedValue({
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
    });
    notificationRepo.saveUserNotificationCategoryPrefs.mockRejectedValue(
      new Error('category save failed'),
    );
    const result = await service.updateNotificationPreferences(data, principal);
    expect(result).toBeNull();
  });

  it('handles null values in category response with nullish coalescing', async () => {
    notificationRepo.getUserNotificationCategoryPrefs.mockResolvedValue([
      {
        categoryId: null, // Testing null categoryId
        categoryName: 'General',
        categoryCode: 'general',
        severity: 'info',
        description: 'General notifications',
        emailOverride: null,
        smsOverride: null,
        inAppOverride: null,
      },
    ]);
    notificationRepo.getUserNotificationGlobalPrefs.mockResolvedValue({
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
    });
    const result = await service.getNotificationPreferences(userId, principal);
    expect(result).toBeDefined();
    expect(result?.categories[0].categoryId).toBeNull();
    expect(result?.categories[0].emailOverride).toBeNull();
  });

  it('handles missing override values with nullish coalescing in update', async () => {
    const data = {
      userId,
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
      categories: [
        {
          categoryId: userId,
          categoryName: 'General',
          categoryCode: 'general',
          severity: 'info',
          description: 'General notifications',
          // No override values provided
        },
      ],
    };
    notificationRepo.saveUserNotificationGlobalPrefs.mockResolvedValue({
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
    });
    notificationRepo.saveUserNotificationCategoryPrefs.mockResolvedValue({
      categoryId: userId,
      categoryName: null,
      categoryCode: null,
      severity: null,
      description: null,
      emailOverride: null,
      smsOverride: null,
      inAppOverride: null,
    });
    const result = await service.updateNotificationPreferences(data, principal);
    expect(result).toBeDefined();
    expect(result?.categories[0].categoryName).toBe('');
    expect(result?.categories[0].categoryCode).toBe('');
  });
});
