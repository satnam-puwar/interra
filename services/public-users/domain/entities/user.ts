import { Entity } from '@intterra/shared-domain/entities';

// UserAttributes: Defines the attributes for a user entity.
export interface UserAttributes {
  providerId: string; // Password with the user.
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
}