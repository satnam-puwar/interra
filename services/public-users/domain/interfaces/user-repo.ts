import type { User, UserAttributes } from '../entities';

// UserRepository: Interface defining methods for interacting with the user data repository.
export interface UserRepository {

  // add: Adds a new user to the repository.
  // Accepts user attributes excluding the 'isActive' property.
  // Returns the created User entity.
  add(user: Omit<UserAttributes, 'isActive'>): Promise<User>;

  // getByEmail: Retrieves a user from the repository by their email address.
  // Returns the User entity if found, or null if no user exists with the given email.
  getByEmail(email: string): Promise<User | null>;

  // getByCognitoId: Retrieves a user from the repository by their Cognito ID.
  // Returns the User entity if found, or null if no user exists with the given Cognito ID.
  getByCognitoId(cognitoId: string): Promise<User | null>;

  // updateByCognitoId: Updates a user's attributes in the repository using their Cognito ID.
  // Accepts partial user attributes for updating specific fields.
  // Returns the updated User entity.
  updateByCognitoId(cognitoId: string, user: Partial<UserAttributes>): Promise<User>;
}