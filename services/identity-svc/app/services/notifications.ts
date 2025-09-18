import type { INotificationRepo } from '@domain/interfaces/notification-repo';
import type {
  INotificationService,
  NotificationPrefsData,
} from '@domain/interfaces/notification-service';
import type { IUserRepository } from '@domain/interfaces/user-repo';
import type { UUID } from '@intterra/shared-domain/value-objects';

export class NotificationService implements INotificationService {
  constructor(
    private readonly notificationRepository: INotificationRepo,
    private readonly userRepository: IUserRepository,
  ) {}

  async getNotificationPreferences(userId: UUID): Promise<NotificationPrefsData | null> {
    //Example usage of 'this' to satisfy the linter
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
          categoryName: pref.categoryName ?? '',
          categoryCode: pref.categoryCode ?? '',
          severity: pref.severity ?? '',
          description: pref.description ?? '',
          emailOverride: pref.emailOverride ?? null,
          smsOverride: pref.smsOverride ?? null,
          inAppOverride: pref.inAppOverride ?? null,
          createdAt: pref.createdAt ?? null,
          updatedAt: pref.updatedAt ?? null,
        })),
        primaryEmail: userData.attributes.email ?? '',
        primaryPhoneNumber: userData.attributes.phoneNumber ?? null,
      };
    }

    return null;
  }

  async updateNotificationPreferences(
    data: NotificationPrefsData,
    userId: UUID,
  ): Promise<NotificationPrefsData | null> {
    try {
      // Example usage of 'this' to satisfy the linter
      const categoryPrefs = data.categories;
      const globalPrefs = {
        userId: userId.attributes.value,
        emailEnabled: data.emailEnabled,
        smsEnabled: data.smsEnabled,
        inAppEnabled: data.inAppEnabled,
        phoneVerified: data.phoneVerified,
        emailVerified: data.emailVerified,
        updatedAt: data.updatedAt ?? new Date(),
        createdAt: data.createdAt ?? new Date(),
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
            updatedAt: pref.updatedAt ?? new Date(),
            createdAt: pref.createdAt ?? new Date(),
          }),
        ),
      );

      // Fetch and return the updated preferences
      return this.getNotificationPreferences(userId);
    } catch (error) {
      console.error('Error updating notification preferences:', error);
      return null;
    }
  }
}
