import type { User } from '@domain/entities';

/**
 * Transforms a User domain entity into a UserDTO.
 * This ensures consistent formatting of user data across the application.
 */
// UserDTO: Represents the data transfer object for a user.
export interface UserDTO {
  id: string; // Unique identifier for the user.
  email: string; // User's email address.
  firstName: string; // User's first name.
  lastName: string; // User's last name.
  fullName: string; // User's full name (combination of first and last name).
  isActive: boolean; // Indicates whether the user's account is active.
  createdAt: string; // Timestamp when the user was created.
  updatedAt: string; // Timestamp when the user was last updated.
  lastLoginAt?: string | null; // Optional timestamp of the user's last login.
}


export const transformUserToDTO = (user: User): UserDTO => ({
  id: user.id?.attributes?.value ?? '',
  email: user.email,
  firstName: user.firstName,
  lastName: user.lastName,
  fullName: user.fullName,
  isActive: user.isActive,
  createdAt: user.createdAt?.toISOString?.() ?? '',
  updatedAt: user.updatedAt?.toISOString?.() ?? '',
  lastLoginAt: user.attributes?.lastLoginAt ? user.attributes.lastLoginAt.toISOString() : null,
});
