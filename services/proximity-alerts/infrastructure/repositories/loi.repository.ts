import type {
  ILocationOfInterestRepository,
  LocationOfInterest,
  CreateLocationOfInterestPayload,
  UpdateLocationOfInterestPayload,
} from '@domain/interfaces';
import type { ProximityDatabase } from '@infrastructure/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { sql, type Kysely, type Selectable } from 'kysely';
import { QueryResultMapper } from '@domain/types';

export class PgLocationOfInterestRepository implements ILocationOfInterestRepository {
  private readonly _client: Kysely<ProximityDatabase>;

  constructor(client: Kysely<ProximityDatabase>) {
    this._client = client;
  }

  async create(loi: CreateLocationOfInterestPayload): Promise<LocationOfInterest> {
    const [created] = await this._client
      .insertInto('proximity.locations_of_interest')
      .values(() => ({
        userId:
          QueryResultMapper.extractField(loi, 'userId') ??
          (loi.userId as UUID).attributes?.value ??
          (loi.userId as string),
        name: loi.name,
        description: loi.description ?? null,
        radiusMeters: loi.radiusMeters,
        enabled: loi.enabled,
        location:
          loi.location != null ? sql<string>`ST_GeogFromText(${loi.location})` : sql<string>`NULL`,
      }))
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
    const [updated] = await this._client
      .updateTable('proximity.locations_of_interest')
      .set(() => ({
        updatedAt: new Date(),
        ...(updates.userId !== undefined
          ? {
              userId:
                QueryResultMapper.extractField(updates, 'userId') ??
                (updates.userId as UUID)?.attributes?.value ??
                (updates.userId as string),
            }
          : {}),
        ...(updates.name !== undefined ? { name: updates.name } : {}),
        ...(updates.description !== undefined ? { description: updates.description ?? null } : {}),
        ...(updates.radiusMeters !== undefined ? { radiusMeters: updates.radiusMeters } : {}),
        ...(updates.enabled !== undefined ? { enabled: updates.enabled } : {}),
        ...('incidentCreationTimestamp' in updates
          ? { incidentCreationTimestamp: updates.incidentCreationTimestamp ?? null }
          : {}),
        ...('location' in updates
          ? {
              location:
                updates.location != null
                  ? sql<string>`ST_GeogFromText(${updates.location})`
                  : sql<string>`NULL`,
            }
          : {}),
      }))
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
      const loiId = QueryResultMapper.extractField(r, 'loiId') as string;
      const userId = QueryResultMapper.extractField(r, 'userId') as string;
      const radiusMeters = QueryResultMapper.extractField(r, 'radiusMeters') as number;
      const distance = QueryResultMapper.extractField(r, 'distance') as number;

      return {
        loiId: new UUID(loiId),
        userId: new UUID(userId),
        radiusMeters,
        distance,
      };
    });
  }
}
