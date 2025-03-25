import type { UserAttributes } from '@intterra/domain/entities';
import { User } from '@intterra/domain/entities';
import { UUID } from '@intterra/domain/value-objects';
import type { Kysely } from 'kysely';
import type { CoreDB } from '@intterra/infrastructure/database/core/database';
import type { UserRepository } from '@intterra/domain/interfaces';

export class PgUserRepo implements UserRepository {
  private readonly _client: Kysely<CoreDB>;

  constructor(client: Kysely<CoreDB>) {
    this._client = client;
  }

  async add(user: UserAttributes): Promise<User> {
    const newUser = await this._client
      .insertInto('core.users')
      .values({
        email: user.email,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return new User({
      email: newUser.email,
    }, new UUID(newUser.id), newUser.createdAt, newUser.updatedAt);
  }

  async getAll(): Promise<User[]> {
    const users = await this._client
      .selectFrom('core.users')
      .selectAll()
      .execute();

    return users.map((user) => {
      return new User({
        email: user.email,
      }, new UUID(user.id), user.createdAt, user.updatedAt);
    });
  }

  async getById(id: UUID): Promise<User | null> {
    const user = await this._client
      .selectFrom('core.users')
      .where('id', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    if (user == null) return null;

    const newUser = new User({
      email: user.email,
    }, new UUID(user.id), user.createdAt, user.updatedAt);

    return newUser;
  }
}