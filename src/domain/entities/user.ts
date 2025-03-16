import { Entity } from './entity';

interface UserAttributes {
  name: string;
  email: string;
}

export class User extends Entity<UserAttributes> {
  public getName(): string {
    return this.attributes.name;
  }

  public getEmail(): string {
    return this.attributes.email;
  }
}