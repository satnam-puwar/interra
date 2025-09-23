import type { INotificationRepo } from '@domain/interfaces/notification-repo';
import type {
  INotificationService,
  NotificationPrefsData,
} from '@domain/interfaces/notification-service';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { SERVICE_NAME } from 'service-name';

export class NotificationService implements INotificationService {
  constructor(
    private readonly notificationRepository: INotificationRepo,
    private readonly userRepository: IUserRepository,
    private readonly authz: IAuthorizationService,
  ) {}

  async getNotificationPreferences(principal: Principal): Promise<NotificationPrefsData | null> {
    const { userId } = principal;
    await this.authz.enforceOrThrow(principal, 'notification-preferences:read', {
      kind: 'notification-preferences',
      id: userId.attributes.value,
      service: SERVICE_NAME,
      uri: `user/notification-preferences/${userId.attributes.value}`,
    });

    const userData = await this.userRepository.getById(userId);
    if (!userData) {
      return null;
    }

    const categoryPrefs =
      await this.notificationRepository.getUserNotificationCategoryPrefs(userId);
    const globalPrefs = await this.notificationRepository.getUserNotificationGlobalPrefs(userId);

    if (globalPrefs == null || categoryPrefs == null || categoryPrefs.length === 0) {
      return null;
    }

    return {
      ...globalPrefs,
      categories: categoryPrefs.map(pref => ({
        categoryId: pref?.categoryId ?? null,
        categoryName: pref.categoryName,
        categoryCode: pref.categoryCode,
        severity: pref.severity,
        description: pref.description,
        emailOverride: pref.emailOverride ?? null,
        smsOverride: pref.smsOverride ?? null,
        inAppOverride: pref.inAppOverride ?? null,
      })),
      userData: {
        primaryEmail: userData.attributes.email ?? null,
        primaryPhoneNumber: userData.attributes.phoneNumber ?? null,
      },
    };
  }

  async updateNotificationPreferences(
    data: NotificationPrefsData,
    principal: Principal,
  ): Promise<NotificationPrefsData | null> {
    try {
      const { userId } = principal;
      await this.authz.enforceOrThrow(principal, 'notification-preferences:update', {
        kind: 'notification-preferences',
        id: userId.attributes.value,
        service: SERVICE_NAME,
        uri: `user/notification-preferences/update`,
      });

      const categoryPrefs = data.categories;
      const globalPrefs = {
        userId: userId.attributes.value,
        emailEnabled: data.emailEnabled,
        smsEnabled: data.smsEnabled,
        inAppEnabled: data.inAppEnabled,
        updatedAt: new Date(),
        createdAt: new Date(),
      };

      const globalData =
        await this.notificationRepository.saveUserNotificationGlobalPrefs(globalPrefs);
      const categoryData = await Promise.all(
        categoryPrefs.map(async pref =>
          this.notificationRepository.saveUserNotificationCategoryPrefs({
            userId: userId.attributes.value,
            categoryId: pref.categoryId,
            emailOverride: pref.emailOverride ?? null,
            smsOverride: pref.smsOverride ?? null,
            inAppOverride: pref.inAppOverride ?? null,
            updatedAt: new Date(),
            createdAt: new Date(),
          }),
        ),
      ).catch((err: unknown) => {
        console.error('Error saving category preferences:', err);
        throw err;
      });

      if (globalData) {
        const userData = await this.userRepository.getById(userId);
        if (!userData) {
          return null;
        }
        return {
          ...globalData,
          categories: categoryData.map(pref => ({
            categoryId: pref?.categoryId ?? '',
            categoryName: pref?.categoryName ?? '',
            categoryCode: pref?.categoryCode ?? '',
            severity: pref?.severity ?? '',
            description: pref?.description ?? null,
            emailOverride: pref?.emailOverride ?? null,
            smsOverride: pref?.smsOverride ?? null,
            inAppOverride: pref?.inAppOverride ?? null,
          })),
          userData: {
            primaryEmail: userData.attributes.email ?? null,
            primaryPhoneNumber: userData.attributes.phoneNumber ?? null,
          },
        };
      }

      return null;
    } catch (error) {
      console.error('Error updating notification preferences:', error);
      return null;
    }
  }
}
