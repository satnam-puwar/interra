import { Entity } from '@intterra/shared-domain/entities';

// UserAttributes: Defines the attributes for a user entity.
export interface IntterraAdminUserAttributes {
    adminId: string
    fusionAuthUserId: string;
    email: string;
    firstName: string;
    lastName: string;
    adminLevel: string;
    active: boolean
    createdBy: string | null;
    notes: string | null;
}

// User: Represents the user entity, extending the base Entity class.
export class IntterraAdminUser extends Entity<IntterraAdminUserAttributes> {

  get fusionAuthUserId(): string {
    return this.attributes.fusionAuthUserId;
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
  get active(): boolean {
    return this.attributes.active;
  }

}