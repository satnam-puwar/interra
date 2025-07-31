// UserDTO: Represents the data transfer object for a user.
export interface UserDTO {
  id: string; // Unique identifier for the user.
  cognitoId: string; // Cognito ID associated with the user.
  email: string; // User's email address.
  firstName: string; // User's first name.
  lastName: string; // User's last name.
  fullName: string; // User's full name (combination of first and last name).
  isActive: boolean; // Indicates whether the user's account is active.
  createdAt: string; // Timestamp when the user was created.
  updatedAt: string; // Timestamp when the user was last updated.
  lastLoginAt?: string; // Optional timestamp of the user's last login.
}
