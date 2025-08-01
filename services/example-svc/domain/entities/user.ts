import { Entity } from '@intterra/shared-domain/entities';

export interface UserAttributes {
  email: string;
}

export class User extends Entity<UserAttributes> {
  get email(): string {
    return this.attributes.email;
  }
}