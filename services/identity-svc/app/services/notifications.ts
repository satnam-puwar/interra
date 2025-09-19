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
      uri: `user/notification-preferences`,
    });

    const userData = await this.userRepository.getById(userId);
    if (!userData) {
      return null;
    }
    const categoryPrefs =
      await this.notificationRepository.getUserNotificationCategoryPrefs(userId);
    const globalPrefs = await this.notificationRepository.getUserNotificationGlobalPrefs(userId);
    if (globalPrefs && categoryPrefs) {
      return {
        ...globalPrefs,
        categories: categoryPrefs.map(pref => ({
          categoryId: pref.categoryId ?? null,
          categoryName: pref.categoryName,
          categoryCode: pref.categoryCode,
          severity: pref.severity,
          description: pref.description,
          emailOverride: pref.emailOverride ?? null,
          smsOverride: pref.smsOverride ?? null,
          inAppOverride: pref.inAppOverride ?? null,
        })),
        primaryEmail: userData.attributes.email ?? null,
        primaryPhoneNumber: userData.attributes.phoneNumber ?? null,
      };
    }

    return null;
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

      await this.notificationRepository.saveUserNotificationGlobalPrefs(globalPrefs);
      await Promise.all(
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
      );

      // Fetch and return the updated preferences
      const userData = await this.userRepository.getById(userId);
      if (!userData) {
        return null;
      }
      const categoryData =
        await this.notificationRepository.getUserNotificationCategoryPrefs(userId);
      const globalData = await this.notificationRepository.getUserNotificationGlobalPrefs(userId);
      if (globalData && categoryData) {
        return {
          ...globalData,
          categories: categoryData.map(pref => ({
            categoryId: pref.categoryId ?? null,
            categoryName: pref.categoryName,
            categoryCode: pref.categoryCode,
            severity: pref.severity,
            description: pref.description,
            emailOverride: pref.emailOverride ?? null,
            smsOverride: pref.smsOverride ?? null,
            inAppOverride: pref.inAppOverride ?? null,
          })),
          primaryEmail: userData.attributes.email ?? null,
          primaryPhoneNumber: userData.attributes.phoneNumber ?? null,
        };
      }
      return null;
    } catch (error) {
      console.error('Error updating notification preferences:', error);
      return null;
    }
  }
}
