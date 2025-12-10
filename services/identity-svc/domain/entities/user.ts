// domain/entities/user.ts

import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Role } from './role';
import type { Group } from './group';
import { BadValueError, UniqueConstraintViolationError } from '@intterra/errors';

export interface UserAttributes {
  authId: UUID;
  tenantId: UUID;
  firstName: string;
  middleName: string | null;
  lastName: string;
  email: string;
  username: string;
  phoneNumber?: string | undefined;
  isActive: boolean;
  emailVerified: boolean;
  accountExpiry?: Date | null;
}

export class User extends Entity<UserAttributes> {
  private _roles: Role[] = [];
  private _groups: Group[] = [];

  private static readonly EMAIL_REGEX =
    /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
  private static readonly PHONE_REGEX = /^\+?[0-9().\-\s]{6,20}$/;

  private static validatePhoneNumber(phoneNumber: string): void {
    const pn = (phoneNumber ?? '').trim();
    if (!this.PHONE_REGEX.test(pn)) {
      throw new BadValueError('Invalid phone number format');
    }
  }

  private static validateEmail(email: string): void {
    if (!email || email.trim().length === 0) {
      throw new BadValueError('Email cannot be empty');
    }

    if (email.length > 254) {
      throw new BadValueError('Email address is too long');
    }

    if (!this.EMAIL_REGEX.test(email)) {
      throw new BadValueError('Invalid email format');
    }
  }

  private static validateRoles(roles: Role[]): void {
    // Check for duplicates
    const roleIds = new Set<string>();
    for (const role of roles) {
      const roleIdStr = role.id.attributes.value; // Use the UUID's value property
      if (roleIds.has(roleIdStr)) {
        throw new UniqueConstraintViolationError(`Duplicate role detected: ${role.attributes.name}`);
      }
      roleIds.add(roleIdStr);

      // Check if role is active
      if (!role.attributes.isActive) {
        throw new BadValueError(`Cannot assign inactive role: ${role.attributes.name}`);
      }
    }
  }

  private static validateGroups(groups: Group[]): void {
    // Check for duplicates
    const groupIds = new Set<string>();
    for (const group of groups) {
      const groupIdStr = group.id.attributes.value;
      if (groupIds.has(groupIdStr)) {
        throw new UniqueConstraintViolationError(`Duplicate group detected: ${group.attributes.name}`);
      }
      // Check if group is active
      if (!group.attributes.isActive) {
        continue; // Skip inactive groups
      }

      groupIds.add(groupIdStr);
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
      phoneNumber?: string;
      isActive?: boolean;
      emailVerified?: boolean;
      accountExpiry?: Date | null;
    },
    initialRoles: Role[] = [],
    createdBy: UUID,
    updatedBy: UUID,
  ): User {
    // Domain validation logic here
    this.validateEmail(attributes.email);
    if (attributes.phoneNumber != null) {
      this.validatePhoneNumber(attributes.phoneNumber);
    }

    const firstNameTrim = attributes.firstName != null ? attributes.firstName.trim() : '';
    const lastNameTrim = attributes.lastName != null ? attributes.lastName.trim() : '';

    if (firstNameTrim.length === 0) {
      throw new BadValueError('First name cannot be empty');
    }

    if (lastNameTrim.length === 0) {
      throw new BadValueError('Last name cannot be empty');
    }

    // Enforce sensible length limits from API schema
    if (firstNameTrim.length > 100) {
      throw new BadValueError('First name is too long');
    }

    if (lastNameTrim.length > 100) {
      throw new BadValueError('Last name is too long');
    }

    const usernameTrim = attributes.username != null ? attributes.username.trim() : '';
    if (usernameTrim.length === 0) {
      throw new BadValueError('Username cannot be empty');
    }
    // Enforce username length and character rules to match HTTP schema
    if (usernameTrim.length < 3) {
      throw new BadValueError('Username is too short');
    }
    if (usernameTrim.length > 50) {
      throw new BadValueError('Username is too long');
    }
    if (/\s/.test(usernameTrim)) {
      throw new BadValueError('Username cannot contain whitespace');
    }

    const user = new User(
      {
        authId: attributes.authId,
        tenantId: attributes.tenantId,
        firstName: firstNameTrim,
        middleName: attributes.middleName != null ? attributes.middleName.trim() : null,
        lastName: lastNameTrim,
        email: attributes.email.toLowerCase().trim(),
        username: usernameTrim,
        ...(attributes.phoneNumber != null && { phoneNumber: attributes.phoneNumber.trim() }),
        isActive: attributes.isActive ?? true,
        emailVerified: attributes.emailVerified ?? true,
        accountExpiry: attributes.accountExpiry ?? null,
      },
      {
        createdBy,
        updatedBy,
        // id, createdAt, updatedAt will be auto-generated
      },
    );
    if (initialRoles.length > 0) {
      user._setInitialRoles(initialRoles);
    }

    return user;
  }

  private _setInitialRoles(roles: Role[]): void {
    this._roles = [...roles];
  }

  assignRole(role: Role): void {
    // Business validation
    if (this._roles.some(r => r.id.equals(role.id))) {
      throw new UniqueConstraintViolationError(`Role ${role.attributes.name} already assigned`);
    }

    if (!role.attributes.isActive) {
      throw new BadValueError(`Cannot assign inactive role: ${role.attributes.name}`);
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

  assignGroup(group: Group): void {
    // Business validation
    if (this._groups.some(g => g.id.equals(group.id))) {
      throw new UniqueConstraintViolationError(`Group ${group.attributes.name} already assigned`);
    }

    if (!group.attributes.isActive) {
      return;
    }

    this._groups.push(group);
  }

  assignGroups(groups: Group[]): void {
    groups.forEach(group => this.assignGroup(group));
  }

  get groups(): readonly Group[] {
    return [...this._groups];
  }

  setGroups(groups: Group[]): void {
    User.validateGroups(groups);
    this._groups = [...groups];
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
    const fn = firstName.trim();
    const ln = lastName.trim();
    const mn = middleName != null ? middleName.trim() : null;
    if (fn.length === 0 || ln.length === 0) {
      throw new BadValueError('First or last name cannot be empty');
    }

    this.attributes.firstName = fn;
    this.attributes.middleName = mn;
    this.attributes.lastName = ln;
    this.touch(actorId);
  }

  updatePhoneNumber(phoneNumber: string | undefined, actorId: UUID): void {
    if (phoneNumber != null) {
      User.validatePhoneNumber(phoneNumber);
      this.attributes.phoneNumber = phoneNumber.trim();
    } else {
      delete this.attributes.phoneNumber;
    }
    this.touch(actorId);
  }

  updateAccountExpiry(accountExpiry: Date, actorId: UUID): void {
    this.attributes.accountExpiry = accountExpiry;
    this.touch(actorId);
  }
}
