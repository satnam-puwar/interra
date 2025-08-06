// domain/entities/user.ts

import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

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

    return new User(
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
