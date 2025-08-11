import type { Kysely } from 'kysely';
import type {ILocationService} from '@domain/interfaces/location-service';
import type {ILocationRepository} from '@domain/interfaces/location-repo';
import type { LocationAttributes } from '@domain/entities/location';
import { Location } from '@domain/entities/location';
import type { PublicUsersDB } from '../database/database';
import { NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';

function constructLocation(locationData: {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  radiusMiles: number;
  createdAt: Date;
  updatedAt: Date;
}): Location {
  return new Location(
    {
      name: locationData.name,
      address: locationData.address,
      latitude: locationData.latitude,
      longitude: locationData.longitude,
      radiusMiles: locationData.radiusMiles
    },
    {
      id: new UUID(locationData.id),
      createdAt: locationData.createdAt,
      updatedAt: locationData.updatedAt,
      createdBy:new UUID('a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'),

    }
  );
}

export class LocationRepository implements ILocationRepository {
  private readonly _client: Kysely<PublicUsersDB>;

  constructor(client: Kysely<PublicUsersDB>) {
    this._client = client;
  }

  async save(user: Location): Promise<Location> {
    // Check if user exists by checking if it has a database-generated timestamp
    const existingUser = await this._client
      .selectFrom('public_users.location')
      .where('id', '=', user.id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    if (existingUser) {
      // UPDATE existing user
      const updated = await this._client
        .updateTable('public_users.location')
        .set({
          name: user.attributes.name,
          address: user.attributes.address,
          latitude: user.attributes.latitude,
          longitude: user.attributes.longitude,
          radiusMiles: user.attributes.radiusMiles
        })
        .where('id', '=', user.id.attributes.value)
        .returningAll()
        .executeTakeFirstOrThrow();

      return constructLocation(updated);
    } else {
      // INSERT new user
      const inserted = await this._client
        .insertInto('public_users.location')
        .values({
          id: user.id.attributes.value,
          name: user.attributes.name,
          address: user.attributes.address,
          latitude: user.attributes.latitude,
          longitude: user.attributes.longitude,
          radiusMiles: user.attributes.radiusMiles
        })
        .returningAll()
        .executeTakeFirstOrThrow();

      return constructLocation(inserted);
    }
  }

  async getById(id: UUID): Promise<Location | null> {
    const user = await this._client
      .selectFrom('public_users.location')
      .where('id', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return user ? constructLocation(user) : null;
  }

  async update(id: UUID, updates: Partial<LocationAttributes>): Promise<Location> {
    const {...rest } = updates;

    const updated = await this._client
      .updateTable('public_users.location')
      .set({
        ...rest
      })
      .where('id', '=', id.attributes.value)
      .returningAll()
      .executeTakeFirstOrThrow()
      .catch((error: unknown) => {
        if (!(error instanceof Error)) throw new Error('Failed to update user for unknown reason');
        if (error.message === 'no result') throw new NotFoundError(`Location with ID ${id.attributes.value} not found`);
        throw new Error(`Failed to update user`, { cause: error });
      });

    return constructLocation(updated);
  }
  async delete(id: UUID): Promise<void> {
    await this._client
      .deleteFrom('public_users.location')
      .where('id', '=', id.attributes.value)
      .execute();
  }
}
