import type { User } from '../entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

// UserRepository: Interface defining methods for interacting with the user data repository.
export interface IUserRepository {

  // save: Saves a user entity to the repository (handles both insert and update).
  // Accepts a User entity created by domain factory methods.
  // Returns the saved User entity with updated metadata.
  save(user: User): Promise<User>;

  // getByEmail: Retrieves a user from the repository by their email address.
  // Returns the User entity if found, or null if no user exists with the given email.
  getByEmail(email: string): Promise<User | null>;

  // getById: Retrieves a user from the repository by their UUID.
  // Returns the User entity if found, or null if no user exists with the given ID.
  getById(id: UUID): Promise<User | null>;

  // delete: Removes a user from the repository by their UUID.
  // Returns void when the deletion is complete.
  deleteById(id: UUID): Promise<void>;
}