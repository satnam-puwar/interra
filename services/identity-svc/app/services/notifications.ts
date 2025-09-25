import type { INotificationRepo } from '@domain/interfaces/notification-repo';
import type {
  INotificationService,
  NotificationPrefsRequestData,
  NotificationPrefsResponseData,
} from '@domain/interfaces/notification-service';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from 'service-name';

export class NotificationService implements INotificationService {
  constructor(
    private readonly notificationRepository: INotificationRepo,
    private readonly authz: IAuthorizationService,
  ) {}

  async getNotificationPreferences(
    userId: UUID,
    principal: Principal,
  ): Promise<NotificationPrefsResponseData | null> {
    await this.authz.enforceOrThrow(principal, 'notification-preferences:read', {
      kind: 'notification-preferences',
      id: principal.userId.attributes.value,
      service: SERVICE_NAME,
      uri: `user/${principal.userId.attributes.value}/notification-preferences/`,
    });

    const categoryPrefs =
      await this.notificationRepository.getUserNotificationCategoryPrefs(userId);
    const globalPrefs = await this.notificationRepository.getUserNotificationGlobalPrefs(userId);

    if (globalPrefs == null || categoryPrefs == null || categoryPrefs.length === 0) {
      return null;
    }

    console.log('Fetched globalPrefs:', globalPrefs);
    console.log('Fetched categoryPrefs:', categoryPrefs);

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
    };
  }

  async updateNotificationPreferences(
    data: NotificationPrefsRequestData,
    principal: Principal,
  ): Promise<NotificationPrefsResponseData | null> {
    try {
      const userId = new UUID(data.userId);
      await this.authz.enforceOrThrow(principal, 'notification-preferences:update', {
        kind: 'notification-preferences',
        id: principal.userId.attributes.value,
        service: SERVICE_NAME,
        uri: `user/${principal.userId.attributes.value}/notification-preferences/update`,
      });

      const categoryPrefs = data.categories;
      const globalPrefs = {
        userId: userId,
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
            userId: userId,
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
        return {
          ...globalData,
          categories: categoryData.map(pref => ({
            categoryId: pref?.categoryId as UUID,
            categoryName: pref?.categoryName ?? '',
            categoryCode: pref?.categoryCode ?? '',
            severity: pref?.severity ?? '',
            description: pref?.description ?? null,
            emailOverride: pref?.emailOverride ?? null,
            smsOverride: pref?.smsOverride ?? null,
            inAppOverride: pref?.inAppOverride ?? null,
          })),
        };
      }

      return null;
    } catch (error) {
      console.error('Error updating notification preferences:', error);
      return null;
    }
  }
}
