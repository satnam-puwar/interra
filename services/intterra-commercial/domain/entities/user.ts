// domain/entities/user.ts

import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface UserAttributes {
  authId: UUID;
  tenantId: UUID;
  firstName: string;
  middleName?: string | null;
  lastName: string;
  email: string;
  username: string;
  mfaName?: string | null;
  mfaEnabled?: boolean;
  isSystemApplicationUser: boolean;
  isActive: boolean;
  createdBy?: string | null;
}

export class User extends Entity<UserAttributes> {
  activate(): void {
    this.attributes.isActive = true;
  }

  deactivate(): void {
    this.attributes.isActive = false;
  }

  enableMfa(mfaName: string): void {
    this.attributes.mfaEnabled = true;
    this.attributes.mfaName = mfaName;
  }

  disableMfa(): void {
    this.attributes.mfaEnabled = false;
    this.attributes.mfaName = null;
  }

  updateName(firstName: string, middleName: string | null, lastName: string): void {
    this.attributes.firstName = firstName;
    this.attributes.middleName = middleName;
    this.attributes.lastName = lastName;
  }
}
