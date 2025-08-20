import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

// UserAttributes: Defines the attributes for a user entity.
export interface UserAttributes {
  providerId: string; // Provider ID for the user.
  password: string; // Password with the user.
  email: string; // User's email address.
  firstName: string; // User's first name.
  lastName: string; // User's last name.
  isActive: boolean; // Indicates whether the user's account is active.
  lastLoginAt?: Date | null; // Optional timestamp of the user's last login.
  picture?: string | null; // Optional URL of the user's profile picture.
}

// User: Represents the user entity, extending the base Entity class.
export class User extends Entity<UserAttributes> {

  // Getter for password: Returns the password of the user.
  get password(): string {
    return this.attributes.password;
  }

  // Getter for email: Returns the email address of the user.
  get email(): string {
    return this.attributes.email;
  }

  // Getter for fullName: Returns the full name of the user by combining first and last names.
  get fullName(): string {
    return `${this.attributes.firstName} ${this.attributes.lastName}`;
  }

  // Getter for firstName: Returns the first name of the user.
  get firstName(): string {
    return this.attributes.firstName;
  }

  // Getter for lastName: Returns the last name of the user.
  get lastName(): string {
    return this.attributes.lastName;
  }

  // Getter for isActive: Returns whether the user's account is active.
  get isActive(): boolean {
    return this.attributes.isActive;
  }

  // isProfileComplete: Checks if the user's profile is complete by verifying required attributes.
  isProfileComplete(): boolean {
    return !!(this.attributes.firstName &&
      this.attributes.lastName &&
      this.attributes.email);
  }

  // updateLastLogin: Updates the last login timestamp to the current date and time.
  updateLastLogin(): void {
    this.attributes.lastLoginAt = new Date();
  }

  // activate: Activates the user account
  activate(): void {
    this.attributes.isActive = true;
  }

  // deactivate: Deactivates the user account
  deactivate(): void {
    this.attributes.isActive = false;
  }

  /**
   * Updates the user's profile information.
   * @param data - The profile data to update.
   * @param updatedBy - The ID of the user performing the update.
   */
  public updateProfile(data: { firstName?: string; lastName?: string }, updatedBy: UUID): void {
    if (data.firstName !== undefined) {
      if (data.firstName.trim().length === 0) {
        throw new Error('First name cannot be empty');
      }
      this.attributes.firstName = data.firstName;
    }
    if (data.lastName !== undefined) {
      if (data.lastName.trim().length === 0) {
        throw new Error('Last name cannot be empty');
      }
      this.attributes.lastName = data.lastName;
    }
    this.updatedBy = updatedBy; // Update the user who made the changes
    this.touch(updatedBy); // This will update the `updatedAt` timestamp
  }


  // Static factory method for creating new users
  static create(
    attributes: {
      providerId: string;
      password: string;
      email: string;
      firstName: string;
      lastName: string;
      isActive?: boolean;
      lastLoginAt?: Date | null;
      picture?: string | null;
    },
    createdBy: UUID
  ): User {
    // Domain validation logic
    if (!attributes.email.includes('@')) {
      throw new Error('Invalid email format');
    }

    if (attributes.email.trim().length === 0) {
      throw new Error('Email cannot be empty');
    }

    // Allow empty names during initial registration - they can be filled later during profile completion
    // Names will be validated when updated via updateProfile() method

    // TODO: Remove password and providerId checks. Provider ID will always be present
    if (attributes.providerId === null && attributes.password.trim().length === 0) {
      throw new Error('Password cannot be empty');
    }

    if (attributes.providerId === null && attributes.password.length < 8) {
      throw new Error('Password must be at least 8 characters long');
    }

    if (attributes.providerId.trim().length === 0) {
      throw new Error('Provider ID cannot be empty');
    }

    // Validate picture URL if provided
    if (typeof attributes.picture === 'string' && attributes.picture.trim().length > 0) {
      try {
        new URL(attributes.picture);
      } catch {
        throw new Error('Invalid picture URL format');
      }
    }


    return new User(
      {
        providerId: attributes.providerId.trim(),
        password: attributes.password, // Keep password as-is (should be hashed by caller)
        email: attributes.email.toLowerCase().trim(),
        firstName: attributes.firstName.trim(),
        lastName: attributes.lastName.trim(),
        isActive: attributes.isActive ?? true,
        lastLoginAt: attributes.lastLoginAt ?? null,
        picture: attributes.picture?.trim() ?? null,
      },
      {
        createdBy,
        updatedBy: createdBy, // Set updatedBy to the same as createdBy for new entities
        // id, createdAt, updatedAt will be auto-generated
      }
    );
  }
}
