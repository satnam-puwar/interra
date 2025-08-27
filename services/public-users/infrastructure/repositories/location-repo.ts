import type { Kysely } from 'kysely';
import type { ILocationRepository, CreateLocationRequest } from '@domain/interfaces/location-repo';
import type { LocationAttributes } from '@domain/entities/location';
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

  async save(request: CreateLocationRequest): Promise<Location> {
    const location = Location.create(
      {
        userId: new UUID(request.userId.attributes.value),
        name: request.name,
        address: request.address ?? null,
        latitude: request.latitude,
        longitude: request.longitude ?? null,
        radiusMiles: request.radiusMiles ?? null,
        isPrimary: request.isPrimary ?? true,
      },
      request.createdBy,
    );

    // === Ensure only one primary per user ===
    if (location.attributes.isPrimary === true) {
      await this._client
        .updateTable('public_users.location')
        .set({ isPrimary: false })
        .where('userId', '=', location.attributes.userId.attributes.value)
        .execute();
    }

    // === Insert new location (UUID → string for DB) ===
    const inserted = await this._client
      .insertInto('public_users.location')
      .values({
        id: location.id.attributes.value, // UUID → string
        userId: location.attributes.userId.attributes.value, // UUID → string
        name: location.attributes.name,
        address: location.attributes.address ?? '',
        latitude: location.attributes.latitude,
        longitude: location.attributes.longitude ?? 0,
        radiusMiles: location.attributes.radiusMiles ?? 0,
        isPrimary: location.attributes.isPrimary ?? true,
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

  async update(id: UUID, updates: Partial<LocationAttributes>): Promise<Location> {
    const updateData: any = {};
    if (updates.userId !== undefined) updateData.userId = updates.userId;
    if (updates.name !== undefined) updateData.name = updates.name;
    if (updates.address !== undefined) updateData.address = updates.address ?? '';
    if (updates.latitude !== undefined) updateData.latitude = updates.latitude;
    if (updates.longitude !== undefined) updateData.longitude = updates.longitude ?? 0;
    if (updates.radiusMiles !== undefined) updateData.radiusMiles = updates.radiusMiles ?? 0;
    if (updates.isPrimary !== undefined) updateData.isPrimary = updates.isPrimary ?? true;

    const updated = await this._client
      .updateTable('public_users.location')
      .set(updateData)
      .where('id', '=', id.attributes.value)
      .returningAll()
      .executeTakeFirstOrThrow()
      .catch((error: unknown) => {
        if (!(error instanceof Error))
          throw new Error('Failed to update location for unknown reason');
        if (error.message === 'no result')
          throw new NotFoundError(`Location with ID ${id.attributes.value} not found`);
        throw new Error(`Failed to update location`, { cause: error });
      });

    // return constructLocation(updated);
    return constructLocation({
      ...updated,
      userId: new UUID(updated.userId),
    });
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
