import { Entity } from './entity';

export interface UserAttributes {
  email: string;
}

export class User extends Entity<UserAttributes> {
  get email(): string {
    return this.attributes.email;
  }
}