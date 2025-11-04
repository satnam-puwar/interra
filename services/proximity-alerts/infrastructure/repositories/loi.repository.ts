import type {
  ILocationOfInterestRepository,
  CreateLocationOfInterestPayload,
  UpdateLocationOfInterestPayload,
} from '@domain/interfaces';
import { LocationOfInterest } from '@domain/entities';
import type { ProximityDatabase } from '@infrastructure/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { sql, type Kysely, type Selectable } from 'kysely';
import { QueryResultMapper } from '@infrastructure/utils/query-result-mapper';

export class PgLocationOfInterestRepository implements ILocationOfInterestRepository {
  private readonly _client: Kysely<ProximityDatabase>;

  constructor(client: Kysely<ProximityDatabase>) {
    this._client = client;
  }

  async create(loi: CreateLocationOfInterestPayload): Promise<LocationOfInterest> {
    // Extract UUID values upfront
    const userIdValue = loi.userId.attributes.value;

    // Handle location
    const locationValue =
      loi.location != null ? sql<string>`ST_GeogFromText(${loi.location})` : sql<string>`NULL`;

    // Build clean values object
    const values = {
      userId: userIdValue,
      name: loi.name,
      description: loi.description ?? null,
      radiusMeters: loi.radiusMeters,
      enabled: loi.enabled,
      location: locationValue,
      notificationMethods: ['push'],
    };

    const [created] = await this._client
      .insertInto('proximity.locations_of_interest')
      .values(values)
      .returningAll()
      .execute();

    return PgLocationOfInterestRepository.mapToLocationOfInterest(created);
  }

  async getById(loiId: UUID): Promise<LocationOfInterest | null> {
    const loi = await this._client
      .selectFrom('proximity.locations_of_interest')
      .where('loiId', '=', loiId.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return loi != null ? PgLocationOfInterestRepository.mapToLocationOfInterest(loi) : null;
  }

  async getByUserId(userId: UUID): Promise<LocationOfInterest[]> {
    const lois = await this._client
      .selectFrom('proximity.locations_of_interest')
      .where('userId', '=', userId.attributes.value)
      .selectAll()
      .orderBy('createdAt', 'desc')
      .execute();

    return lois.map(PgLocationOfInterestRepository.mapToLocationOfInterest);
  }

  async getEnabledByUserId(userId: UUID): Promise<LocationOfInterest[]> {
    const lois = await this._client
      .selectFrom('proximity.locations_of_interest')
      .where('userId', '=', userId.attributes.value)
      .where('enabled', '=', true)
      .selectAll()
      .orderBy('createdAt', 'desc')
      .execute();

    return lois.map(PgLocationOfInterestRepository.mapToLocationOfInterest);
  }

  async update(
    loiId: UUID,
    updates: UpdateLocationOfInterestPayload,
  ): Promise<LocationOfInterest | null> {
    // Build update object cleanly
    const updateData: Record<string, unknown> = {
      updatedAt: new Date(),
    };

    if (updates.userId !== undefined) {
      updateData.userId = updates.userId.attributes.value;
    }
    if (updates.name !== undefined) {
      updateData.name = updates.name;
    }
    if (updates.description !== undefined) {
      updateData.description = updates.description ?? null;
    }
    if (updates.radiusMeters !== undefined) {
      updateData.radiusMeters = updates.radiusMeters;
    }
    if (updates.enabled !== undefined) {
      updateData.enabled = updates.enabled;
    }
    if ('incidentCreationTimestamp' in updates) {
      updateData.incidentCreationTimestamp = updates.incidentCreationTimestamp ?? null;
    }
    if ('location' in updates) {
      updateData.location =
        updates.location != null
          ? sql<string>`ST_GeogFromText(${updates.location})`
          : sql<string>`NULL`;
    }

    const [updated] = await this._client
      .updateTable('proximity.locations_of_interest')
      .set(updateData)
      .where('loiId', '=', loiId.attributes.value)
      .returningAll()
      .execute();

    return updated != null ? PgLocationOfInterestRepository.mapToLocationOfInterest(updated) : null;
  }

  async delete(loiId: UUID): Promise<boolean> {
    const result = await this._client
      .deleteFrom('proximity.locations_of_interest')
      .where('loiId', '=', loiId.attributes.value)
      .executeTakeFirst();

    const num = (result as { numDeletedRows?: bigint | number } | undefined)?.numDeletedRows;
    if (typeof num === 'bigint' || typeof num === 'number') {
      return Number(num) > 0;
    }
    return result !== undefined && result !== null;
  }

  private static mapToLocationOfInterest(
    data: Selectable<ProximityDatabase['proximity.locations_of_interest']>,
  ): LocationOfInterest {
    return LocationOfInterest.fromRepository({
      loiId: new UUID(data.loiId),
      userId: new UUID(data.userId),
      name: data.name,
      description: data.description ?? undefined,
      location: data.location,
      radiusMeters: data.radiusMeters,
      enabled: data.enabled,
      incidentCreationTimestamp: data.incidentCreationTimestamp ?? undefined,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    });
  }

  async findEnabledWithinDistanceOfPoint(
    pointWkt: string,
    maxDistanceMeters: number,
  ): Promise<Array<{ loiId: UUID; userId: UUID; radiusMeters: number; distanceMeters: number }>> {
    const rows = await this._client
      .selectFrom('proximity.locations_of_interest as loi')
      .select(_eb => [
        'loi.loiId',
        'loi.userId',
        'loi.radiusMeters',
        sql<number>`ST_Distance(loi.location, ST_GeogFromText(${pointWkt}))`.as('distanceMeters'),
      ])
      .where('loi.enabled', '=', true)
      .where(
        sql<boolean>`ST_DWithin(loi.location, ST_GeogFromText(${pointWkt}), ${maxDistanceMeters})`,
      )
      .execute();

    return rows.map(r => {
      const loiId = QueryResultMapper.extractField(r, 'loiId');
      const userId = QueryResultMapper.extractField(r, 'userId');
      const radiusMeters = QueryResultMapper.extractField(r, 'radiusMeters');
      const distanceMeters = QueryResultMapper.extractField(r, 'distanceMeters');

      if (loiId === undefined) {
        throw new Error('Missing required field: loiId');
      }
      if (userId === undefined) {
        throw new Error('Missing required field: userId');
      }
      if (radiusMeters === undefined) {
        throw new Error('Missing required field: radiusMeters');
      }
      if (distanceMeters === undefined) {
        throw new Error('Missing required field: distanceMeters');
      }

      return {
        loiId: new UUID(loiId as string),
        userId: new UUID(userId as string),
        radiusMeters: radiusMeters as number,
        distanceMeters: distanceMeters as number,
      };
    });
  }
}
