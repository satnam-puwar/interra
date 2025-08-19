import type { Kysely } from 'kysely';
import type {ILocationRepository, CreateLocationRequest} from '@domain/interfaces/location-repo';
import type { LocationAttributes } from '@domain/entities/location';
import { Location } from '@domain/entities/location';
import type { PublicUsersDB } from '../database/database';
import { NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';

function constructLocation(locationData: {
  id: string;
  userId: string;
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
      address: locationData.address || null,
      latitude: locationData.latitude,
      longitude: locationData.longitude === 0 ? null : locationData.longitude,
      radiusMiles: locationData.radiusMiles === 0 ? null : locationData.radiusMiles,
      isPrimary: locationData.isPrimary, // Default to active for existing records
      isActive: true // Default to active for existing records
    },
    {
      id: new UUID(locationData.id),
      createdAt: locationData.created_at,
      updatedAt: locationData.updated_at,
      createdBy: new UUID('a2c98d6f-7b1e-4c5d-8a3f-9e8c4b2a6f5d'), // Default createdBy
    }
  );
}

export class LocationRepository implements ILocationRepository {
  private readonly _client: Kysely<PublicUsersDB>;

  constructor(client: Kysely<PublicUsersDB>) {
    this._client = client;
  }

  async save(request: CreateLocationRequest): Promise<Location> {
    // Create Location entity using the static create method
    const location = Location.create(
      {
        userId: request.userId,
        name: request.name,
        address: request.address ?? null,
        latitude: request.latitude,
        longitude: request.longitude ?? null,
        radiusMiles: request.radiusMiles ?? null,
        isPrimary: request.isPrimary ?? true,
        isActive: request.isActive ?? true,
      },
      request.createdBy
    );

    // Insert new location
    const inserted = await this._client
      .insertInto('public_users.location')
      .values({
        id: location.id.attributes.value,
        userId: location.attributes.userId,
        name: location.attributes.name,
        address: location.attributes.address || '',
        latitude: location.attributes.latitude,
        longitude: location.attributes.longitude || 0,
        radiusMiles: location.attributes.radiusMiles || 0,
        isPrimary: location.attributes.isPrimary??true,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return constructLocation(inserted);
  }

  async getById(id: UUID): Promise<Location | null> {
    const location = await this._client
      .selectFrom('public_users.location')
      .where('id', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();
    return location ? constructLocation(location) : null;
  }

  async update(id: UUID, updates: Partial<LocationAttributes>): Promise<Location> {
    const updateData: any = {};
    if (updates.userId !== undefined) updateData.userId = new UUID(updates.userId);
    if (updates.name !== undefined) updateData.name = updates.name;
    if (updates.address !== undefined) updateData.address = updates.address || '';
    if (updates.latitude !== undefined) updateData.latitude = updates.latitude;
    if (updates.longitude !== undefined) updateData.longitude = updates.longitude || 0;
    if (updates.radiusMiles !== undefined) updateData.radiusMiles = updates.radiusMiles || 0;
    if (updates.isPrimary !== undefined) updateData.isPrimary = updates.isPrimary || true;

    const updated = await this._client
      .updateTable('public_users.location')
      .set(updateData)
      .where('id', '=', id.attributes.value)
      .returningAll()
      .executeTakeFirstOrThrow()
      .catch((error: unknown) => {
        if (!(error instanceof Error)) throw new Error('Failed to update location for unknown reason');
        if (error.message === 'no result') throw new NotFoundError(`Location with ID ${id.attributes.value} not found`);
        throw new Error(`Failed to update location`, { cause: error });
      });

    return constructLocation(updated);
  }
  async delete(id: UUID): Promise<Location> {
    const updateData: any = {};
    
   updateData.isActive = false;

    const updated = await this._client
      .updateTable('public_users.location')
      .set(updateData)
      .where('id', '=', id.attributes.value)
      .returningAll()
      .executeTakeFirstOrThrow()
      .catch((error: unknown) => {
        if (!(error instanceof Error)) throw new Error('Failed to update location for unknown reason');
        if (error.message === 'no result') throw new NotFoundError(`Location with ID ${id.attributes.value} not found`);
        throw new Error(`Failed to update location`, { cause: error });
      });

    return constructLocation(updated);
  }
}
