// domain/entities/user.ts

import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Role } from './role';

export interface UserAttributes {
  authId: UUID;
  tenantId: UUID;
  firstName: string;
  middleName: string | null;
  lastName: string;
  email: string;
  username: string;
  isActive: boolean;
}

export class User extends Entity<UserAttributes> {

  private _roles: Role[] = [];

  // Static factory method for creating new users
  static create(
    attributes: {
      authId: UUID;
      tenantId: UUID;
      firstName: string;
      middleName: string | null;
      lastName: string;
      email: string;
      username: string;
      isActive?: boolean;
    },
    initialRoles: Role[] = [],
    createdBy: UUID,
    updatedBy: UUID
  ): User {
    // Domain validation logic here
    if (!attributes.email.includes('@')) {
      throw new Error('Invalid email format');
    }

    if (attributes.firstName.trim().length === 0) {
      throw new Error('First name cannot be empty');
    }

    const user = new User(
      {
        authId: attributes.authId,
        tenantId: attributes.tenantId,
        firstName: attributes.firstName.trim(),
        middleName: attributes.middleName != null ? attributes.middleName.trim() : null,
        lastName: attributes.lastName.trim(),
        email: attributes.email.toLowerCase().trim(),
        username: attributes.username.trim(),
        isActive: attributes.isActive ?? true,
      },
      {
        createdBy,
        updatedBy
        // id, createdAt, updatedAt will be auto-generated
      }
    );
    if (initialRoles.length > 0) {
      user._roles = [...initialRoles];
    }

    return user;
  }

  assignRoles(roles: Role[]): void {

    for (const role of roles) {
      if (this._roles.some(r => r.id.equals(role.id))) {
        throw new Error(`Role ${role.attributes.name} already assigned`);
      }

      if (!role.attributes.isActive) {
        throw new Error(`Cannot assign inactive role: ${role.attributes.name}`);
      }
    }

    this._roles.push(...roles);
  }

  get roles(): readonly Role[] {
    return [...this._roles];
  }

  setRoles(roles: Role[]): void {
    this._roles = [...roles];
  }

  activate(actorId: UUID): void {
    this.attributes.isActive = true;
    this.touch(actorId);
  }

  deactivate(actorId: UUID): void {
    this.attributes.isActive = false;
    this.touch(actorId);
  }

  updateName(firstName: string, middleName: string | null, lastName: string, actorId: UUID): void {
    this.attributes.firstName = firstName;
    this.attributes.middleName = middleName;
    this.attributes.lastName = lastName;
    this.touch(actorId);
  }
}
