import type { ILocationOfInterestRepository } from '@domain/repositories';
import type {
  CreateLocationOfInterestPayload,
  UpdateLocationOfInterestPayload,
} from '@domain/interfaces/location-of-interest-service';
import { LocationOfInterest, type LocationOfInterestAttributes } from '@domain/entities';
import type { ProximityDatabase } from '@infrastructure/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { EntityMetadata } from '@intterra/shared-domain/entities';
import { sql, type Kysely, type Selectable } from 'kysely';

export class PgLocationOfInterestRepository implements ILocationOfInterestRepository {
  private readonly _client: Kysely<ProximityDatabase>;

  constructor(client: Kysely<ProximityDatabase>) {
    this._client = client;
  }

  /**
   * Parse a POINT WKT string into longitude/latitude components.
   *
   * Supports both:
   * - "POINT(lon lat)"
   * - "SRID=4326;POINT(lon lat)"
   */
  private static parsePointWkt(pointWkt: string): { lon: number; lat: number } {
    const trimmed = pointWkt.trim();
    const pointPart = trimmed.toUpperCase().startsWith('SRID=')
      ? trimmed.substring(trimmed.toUpperCase().indexOf('POINT'))
      : trimmed;

    const match = /^POINT\(\s*([-+]?\d+(\.\d+)?)\s+([-+]?\d+(\.\d+)?)\s*\)$/i.exec(pointPart);
    if (!match) {
      throw new Error('Invalid LOI location format. Expected POINT(lon lat) or SRID=4326;POINT(lon lat)');
    }

    const lon = Number(match[1]);
    const lat = Number(match[3]);

    if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
      throw new Error('Invalid LOI coordinates in point WKT');
    }

    return { lon, lat };
  }

  async create(loi: CreateLocationOfInterestPayload, actorId: UUID): Promise<LocationOfInterest> {
    const userIdValue = loi.userId.attributes.value;
    const actorIdValue = actorId.attributes.value;
    let locationValue: ReturnType<typeof sql<string>>;
    if (loi.location != null) {
      const { lon, lat } = PgLocationOfInterestRepository.parsePointWkt(loi.location);
      locationValue = sql<string>`
        ST_SetSRID(
          ST_MakePoint(${lon}::double precision, ${lat}::double precision),
          4326
        )
      `;
    } else {
      locationValue = sql<string>`NULL`;
    }
    const values = {
      userId: userIdValue,
      name: loi.name,
      description: loi.description ?? null,
      radiusMeters: loi.radiusMeters,
      enabled: loi.enabled,
      incidentCreationTimestamp: loi.incidentCreationTimestamp ?? null,
      location: locationValue,
      notificationMethods: ['push'],
      createdBy: actorIdValue,
      updatedBy: actorIdValue,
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
    actorId: UUID,
  ): Promise<LocationOfInterest | null> {
    const updateData: Record<string, unknown> = {
      updatedAt: new Date(),
      updatedBy: actorId.attributes.value,
    };
    if (updates.userId !== undefined) updateData.userId = updates.userId.attributes.value;
    if (updates.name !== undefined) updateData.name = updates.name;
    if (updates.description !== undefined) updateData.description = updates.description ?? null;
    if (updates.radiusMeters !== undefined) updateData.radiusMeters = updates.radiusMeters;
    if (updates.enabled !== undefined) updateData.enabled = updates.enabled;
    if ('incidentCreationTimestamp' in updates)
      updateData.incidentCreationTimestamp = updates.incidentCreationTimestamp ?? null;
    if ('location' in updates) {
      let newLocation: ReturnType<typeof sql<string>>;
      if (updates.location != null) {
        const { lon, lat } = PgLocationOfInterestRepository.parsePointWkt(updates.location as string);
        newLocation = sql<string>`
          ST_SetSRID(
            ST_MakePoint(${lon}::double precision, ${lat}::double precision),
            4326
          )
        `;
      } else {
        newLocation = sql<string>`NULL`;
      }
      updateData.location = newLocation;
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
    return Number(result?.numDeletedRows ?? 0) > 0;
  }

  private static mapToLocationOfInterest(
    data: Selectable<ProximityDatabase['proximity.locations_of_interest']>,
  ): LocationOfInterest {
    const attributes: LocationOfInterestAttributes = {
      userId: new UUID(data.userId),
      name: data.name,
      description: data.description ?? undefined,
      location: data.location,
      radiusMeters: data.radiusMeters,
      enabled: data.enabled,
      incidentCreationTimestamp: data.incidentCreationTimestamp ?? undefined,
    };

    const metadata: EntityMetadata = {
      id: new UUID(data.loiId),
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
      createdBy: new UUID(data.createdBy),
      updatedBy: new UUID(data.updatedBy),
    };

    return new LocationOfInterest(attributes, metadata);
  }

  async findEnabledWithinDistanceOfPoint(
    pointWkt: string,
    maxDistanceMeters: number,
  ): Promise<Array<{ loiId: UUID; userId: UUID; radiusMeters: number; distanceMeters: number }>> {
    const { lon, lat } = PgLocationOfInterestRepository.parsePointWkt(pointWkt);

    const rows = await this._client
      .selectFrom('proximity.locations_of_interest as loi')
      .select(_eb => [
        'loi.loiId',
        'loi.userId',
        'loi.radiusMeters',
        sql<number>`
          ST_Distance(
            loi.location,
            ST_SetSRID(
              ST_MakePoint(${lon}::double precision, ${lat}::double precision),
              4326
            ),
            true
          )
        `.as('distanceMeters'),
      ])
      .where('loi.enabled', '=', true)
      .where(
        sql<boolean>`
          ST_DWithin(
            loi.location,
            ST_SetSRID(
              ST_MakePoint(${lon}::double precision, ${lat}::double precision),
              4326
            ),
            ${maxDistanceMeters},
            true
          )
        `,
      )
      .execute();

    return rows.map(r => ({
      loiId: new UUID(r.loiId),
      userId: new UUID(r.userId),
      radiusMeters: r.radiusMeters,
      distanceMeters: r.distanceMeters,
    }));
  }
}
