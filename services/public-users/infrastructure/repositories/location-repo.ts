import type { Kysely } from 'kysely';
import type { ILocationRepository } from '@domain/interfaces/location-repo';
import { Location } from '@domain/entities/location';
import type { PublicUsersDB } from '../database/database';
import { NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';

function constructLocation(locationData: {
  id: string;
  userId: UUID;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  radiusMiles: number;
  isPrimary: boolean;
  created_at: Date;
  updated_at: Date;
}): Location {
  return new Location(
    {
      userId: locationData.userId,
      name: locationData.name,
      address: locationData.address,
      latitude: locationData.latitude,
      longitude: locationData.longitude,
      radiusMiles: locationData.radiusMiles,
      isPrimary: locationData.isPrimary, // Default to active for existing records
    },
    {
      id: new UUID(locationData.id),
      createdAt: locationData.created_at,
      updatedAt: locationData.updated_at,
      createdBy: locationData.userId,
      updatedBy: locationData.userId,
    },
  );
}

export class LocationRepository implements ILocationRepository {
  private readonly _client: Kysely<PublicUsersDB>;

  constructor(client: Kysely<PublicUsersDB>) {
    this._client = client;
  }

  async save(location: Location): Promise<Location> {
    // Determine if this is an UPDATE (entity already persisted)
    const existing = await this._client
      .selectFrom('public_users.location')
      .select(['id'])
      .where('id', '=', location.id.attributes.value)
      .executeTakeFirst();

    // If making this location primary, unset other primaries for the user first
    if (location.attributes.isPrimary) {
      await this._client
        .updateTable('public_users.location')
        .set({ isPrimary: false })
        .where('userId', '=', location.attributes.userId.attributes.value)
        .execute();
    }

    if (existing) {
      // UPDATE path
      const updated = await this._client
        .updateTable('public_users.location')
        .set({
          name: location.attributes.name,
          address: location.attributes.address,
          latitude: location.attributes.latitude,
          longitude: location.attributes.longitude,
          radiusMiles: location.attributes.radiusMiles,
          isPrimary: location.attributes.isPrimary,
        })
        .where('id', '=', location.id.attributes.value)
        .returningAll()
        .executeTakeFirstOrThrow();

      return constructLocation({
        ...updated,
        userId: new UUID(updated.userId),
      });
    }

    const inserted = await this._client
      .insertInto('public_users.location')
      .values({
        id: location.id.attributes.value,
        userId: location.attributes.userId.attributes.value,
        name: location.attributes.name,
        address: location.attributes.address,
        latitude: location.attributes.latitude,
        longitude: location.attributes.longitude,
        radiusMiles: location.attributes.radiusMiles,
        isPrimary: location.attributes.isPrimary,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return constructLocation({
      ...inserted,
      userId: new UUID(inserted.userId),
    });
  }

  async getById(id: UUID): Promise<Location | null> {
    const row = await this._client
      .selectFrom('public_users.location')
      .where('id', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    if (!row) return null;

    return constructLocation({
      ...row,
      userId: new UUID(row.userId),
    });
  }

  async getByUserId(userId: UUID): Promise<Location[]> {
    const rows = await this._client
      .selectFrom('public_users.location')
      .where('userId', '=', userId.attributes.value)
      .selectAll()
      .execute(); // 👈 fetch all matching rows

    return rows.map(row =>
      constructLocation({
        ...row,
        userId: new UUID(row.userId), // wrap string into UUID
      }),
    );
  }

  async delete(id: UUID): Promise<boolean> {
    const deleted = await this._client
      .deleteFrom('public_users.location')
      .where('id', '=', id.attributes.value)
      .executeTakeFirst();

    if (deleted == null || deleted.numDeletedRows === BigInt(0)) {
      throw new NotFoundError(`Location with ID ${id.attributes.value} not found`);
    }

    return true;
  }
}
