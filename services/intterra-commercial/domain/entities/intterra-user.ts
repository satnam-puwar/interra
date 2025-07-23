import { Entity } from "@intterra/shared-domain/entities";
import type { UserTypeEnum } from "../../infrastructure/database/schemas/types";

export interface IntterraUserAttributes {
  userId: string;
  fusionAuthUserId: string;
  primaryTenantId: string;
  email: string;
  firstName: string;
  lastName: string;
  userType: UserTypeEnum;
  title: string | null;
  agency: string | null;
  primaryPhone: string | null;
  secondaryPhone: string | null;
  skills: string | null;
  active: boolean;
  isGuest: boolean;
  guestExpiry: Date | null;
  communicationPreferences: {
    emailEnabled: boolean;
    smsEnabled: boolean;
    inAppEnabled: boolean;
  };
}

export class IntterraUser extends Entity<IntterraUserAttributes> {

  get userId(): string {
    return this.attributes.userId;
  }

  get fusionAuthUserId(): string {
    return this.attributes.fusionAuthUserId;
  }

  get primaryTenantId(): string {
    return this.attributes.primaryTenantId;
  }

  get email(): string {
    return this.attributes.email;
  }

  get firstName(): string {
    return this.attributes.firstName;
  }

  get lastName(): string {
    return this.attributes.lastName;
  }

  get userType(): UserTypeEnum {
    return this.attributes.userType;
  }

  get title(): string | null {
    return this.attributes.title;
  }

  get agency(): string | null {
    return this.attributes.agency;
  }

  get primaryPhone(): string | null {
    return this.attributes.primaryPhone;
  }

  get secondaryPhone(): string | null {
    return this.attributes.secondaryPhone;
  }

  get skills(): string | null {
    return this.attributes.skills;
  }

  get active(): boolean {
    return this.attributes.active;
  }

  get isGuest(): boolean {
    return this.attributes.isGuest;
  }

  get guestExpiry(): Date | null {
    return this.attributes.guestExpiry;
  }

  get communicationPreferences(): {
    emailEnabled: boolean;
    smsEnabled: boolean;
    inAppEnabled: boolean;
  } {
    return this.attributes.communicationPreferences;
  }

  activate(): void {
    this.attributes.active = true;
  }

  deactivate(): void {
    this.attributes.active = false;
  }

  updateCommunicationPreferences(newPrefs: Partial<IntterraUserAttributes["communicationPreferences"]>): void {
    this.attributes.communicationPreferences = {
      ...this.attributes.communicationPreferences,
      ...newPrefs,
    };
  }
}
