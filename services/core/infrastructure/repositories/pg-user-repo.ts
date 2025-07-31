import type { UserRepository } from '@domain/interfaces';
import type { Kysely } from 'kysely';
import type { CoreDB } from '../database';
import type { UserAttributes } from '@domain/entities';
import { User } from '@domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';


export class PgUserRepo implements UserRepository {
  private readonly _client: Kysely<CoreDB>;

  constructor(client: Kysely<CoreDB>) {
    this._client = client;
  }

  async add(userAttrs: UserAttributes): Promise<User> {
    const newUser = await this._client
      .insertInto('core.users')
      .values({
        email: userAttrs.email,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return new User({
      email: newUser.email,
    }, {
      id: new UUID(newUser.id),
      createdAt: newUser.createdAt,
      updatedAt: newUser.updatedAt,
      createdBy: new UUID() // TODO: This should come from auth context
    });
  }

  async getAll(): Promise<User[]> {
    const users = await this._client
      .selectFrom('core.users')
      .selectAll()
      .execute();

    return users.map((user) => {
      return new User({
        email: user.email,
      }, {
        id: new UUID(user.id),
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        createdBy: new UUID() // TODO: This should come from database
      });
    });
  }

  async getById(id: UUID): Promise<User | null> {
    const user = await this._client
      .selectFrom('core.users')
      .where('id', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    if (user == null) return null;

    return new User({
      email: user.email,
    }, {
      id: new UUID(user.id),
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      createdBy: new UUID() // TODO: This should come from database
    });
  }

  async update(id: UUID, userAttrs: Partial<UserAttributes>): Promise<User> {
    const updatedUser = await this._client
      .updateTable('core.users')
      .set(userAttrs)
      .where('id', '=', id.attributes.value)
      .returningAll()
      .executeTakeFirstOrThrow()
      .catch((error: unknown) => {
        if (!(error instanceof Error)) throw new Error('Failed to update user for unknown reason');
        if (error.message === 'no result') throw new NotFoundError(`User with ID ${id.attributes.value} not found`);
        throw new Error(`Failed to update user`, { cause: error });
      });

    return new User(
      { email: updatedUser.email },
      {
        id: new UUID(updatedUser.id),
        createdAt: updatedUser.createdAt,
        updatedAt: updatedUser.updatedAt,
        createdBy: new UUID() // TODO: This should come from database
      }
    );
  }

  async delete(id: UUID): Promise<void> {
    await this._client
      .deleteFrom('core.users')
      .where('id', '=', id.attributes.value)
      .returning('core.users.id')
      .executeTakeFirstOrThrow()
      .catch((error: unknown) => {
        if (!(error instanceof Error)) throw new Error('Failed to delete user for unknown reason');
        if (error.message === 'no result') throw new NotFoundError(`User with ID ${id.attributes.value} not found`);
        throw new Error(`Failed to delete user`, { cause: error });
      });
  }
}