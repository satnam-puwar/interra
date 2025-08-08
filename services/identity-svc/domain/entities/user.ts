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

  private static readonly EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

  private static validateEmail(email: string): void {
    if (!email || email.trim().length === 0) {
      throw new Error('Email cannot be empty');
    }

    if (email.length > 254) {
      throw new Error('Email address is too long');
    }

    if (!this.EMAIL_REGEX.test(email)) {
      throw new Error('Invalid email format');
    }
  }

  private static validateRoles(roles: Role[]): void {
    // Check for duplicates
    const roleIds = new Set<string>();
    for (const role of roles) {
      const roleIdStr = role.id.attributes.value; // Use the UUID's value property
      if (roleIds.has(roleIdStr)) {
        throw new Error(`Duplicate role detected: ${role.attributes.name}`);
      }
      roleIds.add(roleIdStr);

      // Check if role is active
      if (!role.attributes.isActive) {
        throw new Error(`Cannot assign inactive role: ${role.attributes.name}`);
      }
    }
  }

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
    this.validateEmail(attributes.email);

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
      user._setInitialRoles(initialRoles);
    }

    return user;
  }

  private _setInitialRoles(roles: Role[]): void {
    this._roles = [...roles];
  }

  // assignRoles(roles: Role[]): void {

  //   for (const role of roles) {
  //     if (this._roles.some(r => r.id.equals(role.id))) {
  //       throw new Error(`Role ${role.attributes.name} already assigned`);
  //     }

  //     if (!role.attributes.isActive) {
  //       throw new Error(`Cannot assign inactive role: ${role.attributes.name}`);
  //     }
  //   }

  //   this._roles.push(...roles);
  // }

  assignRole(role: Role): void {
    // Business validation
    if (this._roles.some(r => r.id.equals(role.id))) {
      throw new Error(`Role ${role.attributes.name} already assigned`);
    }

    if (!role.attributes.isActive) {
      throw new Error(`Cannot assign inactive role: ${role.attributes.name}`);
    }

    this._roles.push(role);
  }

  assignRoles(roles: Role[]): void {
    roles.forEach(role => this.assignRole(role));
  }

  get roles(): readonly Role[] {
    return [...this._roles];
  }

  setRoles(roles: Role[]): void {
    User.validateRoles(roles);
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
