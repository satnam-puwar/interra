// domain/entities/user.ts

import { Entity } from '@intterra/shared-domain/entities';

export interface UserAttributes {
  authId: string;
  firstName: string | null;
  middleName: string | null;
  lastName: string | null;
  email: string;
  username: string;
  mfaName: string | null;
  mfaEnable: boolean;
  isSystemApplicationUser: boolean;
  isActive: boolean;
  createdBy: string;
}

export class User extends Entity<UserAttributes> {

  get authId(): string {
    return this.attributes.authId;
  }

  get firstName(): string | null {
    return this.attributes.firstName;
  }

  get middleName(): string | null {
    return this.attributes.middleName;
  }

  get lastName(): string | null {
    return this.attributes.lastName;
  }

  get email(): string {
    return this.attributes.email;
  }

  get username(): string {
    return this.attributes.username;
  }

  get mfaName(): string | null {
    return this.attributes.mfaName;
  }

  get mfaEnable(): boolean {
    return this.attributes.mfaEnable;
  }

  get isSystemApplicationUser(): boolean {
    return this.attributes.isSystemApplicationUser;
  }

  get isActive(): boolean {
    return this.attributes.isActive;
  }

  activate(): void {
    this.attributes.isActive = true;
  }

  deactivate(): void {
    this.attributes.isActive = false;
  }

  enableMfa(mfaName: string): void {
    this.attributes.mfaEnable = true;
    this.attributes.mfaName = mfaName;
  }

  disableMfa(): void {
    this.attributes.mfaEnable = false;
    this.attributes.mfaName = null;
  }

  updateName(firstName: string | null, middleName: string | null, lastName: string | null): void {
    this.attributes.firstName = firstName;
    this.attributes.middleName = middleName;
    this.attributes.lastName = lastName;
  }
}
