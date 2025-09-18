import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface UserNotificationCategoryPrefsAttributes {
  userId: UUID;
  categoryId: string; // Could be restricted to a union type
  emailOverride?: boolean | null;
  smsOverride?: boolean | null;
  inAppOverride?: boolean | null;
}

export class UserNotificationCategoryPrefs extends Entity<UserNotificationCategoryPrefsAttributes> {
  static create(
    attributes: {
      userId: UUID;
      categoryId: string;
      emailOverride?: boolean | null;
      smsOverride?: boolean | null;
      inAppOverride?: boolean | null;
    },
    createdBy: UUID,
    updatedBy: UUID,
  ): UserNotificationCategoryPrefs {
    return new UserNotificationCategoryPrefs(
      {
        userId: attributes.userId,
        categoryId: attributes.categoryId,
        emailOverride: attributes.emailOverride ?? null,
        smsOverride: attributes.smsOverride ?? null,
        inAppOverride: attributes.inAppOverride ?? null,
      },
      {
        createdBy,
        updatedBy,
      },
    );
  }
}
