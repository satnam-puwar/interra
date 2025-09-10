import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface UserMfaAttributes {
  userId: UUID;
  mfaType: string; // Could be restricted to a union type
  mfaValue?: string | null;
  isEnabled: boolean;
}

export class UserMfa extends Entity<UserMfaAttributes> {
  static create(
    attributes: {
      userId: UUID;
      mfaType: string;
      mfaValue?: string | null;
      isEnabled?: boolean;
    },
    createdBy: UUID,
    updatedBy: UUID,
  ): UserMfa {
    if (!attributes.mfaType || attributes.mfaType.trim().length === 0) {
      throw new Error('MFA type cannot be empty');
    }

    return new UserMfa(
      {
        userId: attributes.userId,
        mfaType: attributes.mfaType.trim().toLowerCase(),
        mfaValue: attributes.mfaValue ?? null,
        isEnabled: attributes.isEnabled ?? false,
      },
      {
        createdBy,
        updatedBy,
      },
    );
  }

  enable(actorId: UUID): void {
    this.attributes.isEnabled = true;
    this.touch(actorId);
  }

  disable(actorId: UUID): void {
    this.attributes.isEnabled = false;
    this.touch(actorId);
  }

  updateMfaValue(newValue: string | null, actorId: UUID): void {
    this.attributes.mfaValue = newValue;
    this.touch(actorId);
  }

  changeMfaType(newType: string, actorId: UUID): void {
    if (!newType || newType.trim().length === 0) {
      throw new Error('MFA type cannot be empty');
    }
    this.attributes.mfaType = newType.trim().toLowerCase();
    this.touch(actorId);
  }
}
