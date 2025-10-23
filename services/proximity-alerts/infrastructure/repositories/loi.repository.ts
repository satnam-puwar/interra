import type {
  ILocationOfInterestRepository,
  LocationOfInterest,
  CreateLocationOfInterestPayload,
  UpdateLocationOfInterestPayload,
} from '@domain/interfaces';
import type { ProximityDatabase } from '@infrastructure/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { sql, type Kysely, type Selectable } from 'kysely';

export class PgLocationOfInterestRepository implements ILocationOfInterestRepository {
  private readonly _client: Kysely<ProximityDatabase>;

  constructor(client: Kysely<ProximityDatabase>) {
    this._client = client;
  }

  async create(loi: CreateLocationOfInterestPayload): Promise<LocationOfInterest> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const values: any = {
      userId:
        (loi.userId as unknown as UUID).attributes?.value ??
        (loi.userId as unknown as string as string),
      name: loi.name,
      description: loi.description ?? null,
      radiusMeters: loi.radiusMeters,
      enabled: loi.enabled,
    };

    if (loi.location != null) {
      values.location = sql`ST_GeogFromText(${loi.location})`;
    } else {
      values.location = null;
    }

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
      .where('loiId', '=', loiId.attributes.value as string)
      .selectAll()
      .executeTakeFirst();

    return loi != null ? PgLocationOfInterestRepository.mapToLocationOfInterest(loi) : null;
  }

  async getByUserId(userId: UUID): Promise<LocationOfInterest[]> {
    const lois = await this._client
      .selectFrom('proximity.locations_of_interest')
      .where('userId', '=', userId.attributes.value as string)
      .selectAll()
      .orderBy('createdAt', 'desc')
      .execute();

    return lois.map(PgLocationOfInterestRepository.mapToLocationOfInterest);
  }

  async getEnabledByUserId(userId: UUID): Promise<LocationOfInterest[]> {
    const lois = await this._client
      .selectFrom('proximity.locations_of_interest')
      .where('userId', '=', userId.attributes.value as string)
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
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updateData: any = {
      updatedAt: new Date(),
    };

    if (updates.userId !== undefined)
      updateData.userId =
        (updates.userId as unknown as UUID)?.attributes?.value ??
        (updates.userId as unknown as string as string);
    if (updates.name !== undefined) updateData.name = updates.name;
    if (updates.description !== undefined) updateData.description = updates.description ?? null;
    if (updates.radiusMeters !== undefined) updateData.radiusMeters = updates.radiusMeters;
    if (updates.enabled !== undefined) updateData.enabled = updates.enabled;
    // For incidentCreationTimestamp, treat explicit undefined as a signal to clear (set NULL)
    if ('incidentCreationTimestamp' in updates) {
      updateData.incidentCreationTimestamp = updates.incidentCreationTimestamp ?? null;
    }

    if ('location' in updates) {
      updateData.location =
        updates.location != null ? sql`ST_GeogFromText(${updates.location})` : null;
    }

    const [updated] = await this._client
      .updateTable('proximity.locations_of_interest')
      .set(updateData)
      .where('loiId', '=', loiId.attributes.value as string)
      .returningAll()
      .execute();

    return updated != null ? PgLocationOfInterestRepository.mapToLocationOfInterest(updated) : null;
  }

  async delete(loiId: UUID): Promise<boolean> {
    const result = await this._client
      .deleteFrom('proximity.locations_of_interest')
      .where('loiId', '=', loiId.attributes.value as string)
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
    return {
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
    };
  }

  async findEnabledWithinDistanceOfPoint(
    pointWkt: string,
    maxDistanceMeters: number,
  ): Promise<Array<{ loiId: UUID; userId: UUID; radiusMeters: number; distance: number }>> {
    const rows = await this._client
      .selectFrom('proximity.locations_of_interest as loi')
      .select(_eb => [
        'loi.loiId',
        'loi.userId',
        'loi.radiusMeters',
        sql<number>`ST_Distance(loi.location, ST_GeogFromText(${pointWkt}))`.as('distance'),
      ])
      .where('loi.enabled', '=', true)
      .where(
        sql<boolean>`ST_DWithin(loi.location, ST_GeogFromText(${pointWkt}), ${maxDistanceMeters})`,
      )
      .execute();

    return rows.map(r => {
      const row = r as unknown as {
        loiId: string;
        userId: string;
        radiusMeters: number;
        distance: number;
      };
      return {
        loiId: new UUID(row.loiId),
        userId: new UUID(row.userId),
        radiusMeters: row.radiusMeters,
        distance: row.distance,
      };
    });
  }
}
