import { Entity } from './entity';

interface UserAttributes {
  name: string;
  email: string;
}

export class User extends Entity<UserAttributes> {
  get name(): string {
    return this.attributes.name;
  }

  get email(): string {
    return this.attributes.email;
  }
}