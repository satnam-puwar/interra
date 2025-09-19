import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NotificationService } from './notifications';
import { UUID } from '@intterra/shared-domain/value-objects';

const mockPrincipal = (userId?: UUID): any => ({
  userId: userId ?? new UUID(),
  authenticated: true,
  tenantId: new UUID(),
  roles: [],
});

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
    principal = mockPrincipal(userId);
  });

  it('returns preferences if user and prefs exist and authorization passes', async () => {
    const user = { attributes: { email: 'test@example.com', phoneNumber: '+1234567890' } };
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
    userRepository.getById.mockResolvedValue(user);
    notificationRepository.getUserNotificationCategoryPrefs.mockResolvedValue(categoryPrefs);
    notificationRepository.getUserNotificationGlobalPrefs.mockResolvedValue(globalPrefs);
    authz.enforceOrThrow.mockResolvedValue(undefined);
    const result = await service.getNotificationPreferences(principal);
    expect(authz.enforceOrThrow).toHaveBeenCalledWith(
      principal,
      'notification-preferences:read',
      expect.objectContaining({ kind: 'notification-preferences' }),
    );
    expect(result).toEqual({
      ...globalPrefs,
      categories: categoryPrefs,
      primaryEmail: 'test@example.com',
      primaryPhoneNumber: '+1234567890',
    });
  });

  it('returns null if user not found', async () => {
    userRepository.getById.mockResolvedValue(null);
    authz.enforceOrThrow.mockResolvedValue(undefined);
    const result = await service.getNotificationPreferences(principal);
    expect(result).toBeNull();
  });

  it('returns null if prefs missing', async () => {
    userRepository.getById.mockResolvedValue({
      attributes: { email: 'a@b.com', phoneNumber: null },
    });
    notificationRepository.getUserNotificationCategoryPrefs.mockResolvedValue(null);
    notificationRepository.getUserNotificationGlobalPrefs.mockResolvedValue(null);
    authz.enforceOrThrow.mockResolvedValue(undefined);
    const result = await service.getNotificationPreferences(principal);
    expect(result).toBeNull();
  });

  it('updates preferences and returns updated preferences with authorization', async () => {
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
    userRepository.getById.mockResolvedValue({
      attributes: { email: 'test@example.com', phoneNumber: '+1234567890' },
    });
    notificationRepository.getUserNotificationCategoryPrefs.mockResolvedValue(
      updatedPrefs.categories,
    );
    notificationRepository.getUserNotificationGlobalPrefs.mockResolvedValue({
      emailEnabled: true,
      smsEnabled: false,
      inAppEnabled: true,
    });
    notificationRepository.saveUserNotificationGlobalPrefs.mockResolvedValue(undefined);
    notificationRepository.saveUserNotificationCategoryPrefs.mockResolvedValue(undefined);
    authz.enforceOrThrow.mockResolvedValue(undefined);
    const result = await service.updateNotificationPreferences(data as any, principal);
    expect(authz.enforceOrThrow).toHaveBeenCalledWith(
      principal,
      'notification-preferences:update',
      expect.objectContaining({ kind: 'notification-preferences' }),
    );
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
      primaryEmail: 'test@example.com',
      primaryPhoneNumber: '+1234567890',
    };
    const result = await service.updateNotificationPreferences(data as any, principal);
    expect(result).toBeNull();
  });
});
