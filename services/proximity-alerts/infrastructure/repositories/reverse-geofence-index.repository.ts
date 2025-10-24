import type {
  IReverseGeofenceIndexRepository,
  ReverseGeofenceIndex,
  CreateReverseGeofenceIndexPayload,
} from '@domain/interfaces';
import type { ProximityDatabase } from '@infrastructure/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { sql, type Insertable, type Kysely, type Selectable } from 'kysely';

// Type definitions for query results that handle both snake_case and camelCase field names
type RgiQueryRow = {
  incident_id?: string;
  distance_meters?: number;
  loi_id?: string;
  // camelCase variants (from CamelCasePlugin)
  incidentId?: string;
  distanceMeters?: number;
  loiId?: string;
};

export class PgReverseGeofenceIndexRepository implements IReverseGeofenceIndexRepository {
  private readonly _client: Kysely<ProximityDatabase>;

  constructor(client: Kysely<ProximityDatabase>) {
    this._client = client;
  }

  async getActiveIncidentsForUser(
    userId: UUID,
  ): Promise<Array<{ incidentId: UUID; distanceMeters: number; loiId: UUID }>> {
    const rows = await this._client
      .selectFrom('proximity.reverse_geofence_index as rgi')
      .select(eb => [
        eb.ref('rgi.incident_id').as('incident_id'),
        eb.ref('rgi.distance_meters').as('distance_meters'),
        eb.ref('rgi.loi_id').as('loi_id'),
      ])
      .where('rgi.user_id', '=', userId.attributes.value as string)
      .where(
        sql<boolean>`exists (
        select 1 from proximity.incidents i
        where i.incident_id = rgi.incident_id
          and i.status = 'active'
          and (i.ended_at is null or i.ended_at > ${new Date()})
      )`,
      )
      .execute();

    return rows.map(r => {
      const row = r as RgiQueryRow;
      const incident = row.incident_id ?? row.incidentId;
      const distance = row.distance_meters ?? row.distanceMeters;
      const loi = row.loi_id ?? row.loiId;

      if (
        typeof incident !== 'string' ||
        incident.length === 0 ||
        typeof distance !== 'number' ||
        typeof loi !== 'string' ||
        loi.length === 0
      ) {
        throw new Error('Missing required fields in RGI query result');
      }

      return {
        incidentId: new UUID(incident),
        distanceMeters: distance,
        loiId: new UUID(loi),
      };
    });
  }

  async getIncidentsForLoi(
    loiId: UUID,
    userId: UUID,
  ): Promise<Array<{ incidentId: UUID; distanceMeters: number }>> {
    const rows = await this._client
      .selectFrom('proximity.reverse_geofence_index as rgi')
      .select(eb => [
        eb.ref('rgi.incident_id').as('incident_id'),
        eb.ref('rgi.distance_meters').as('distance_meters'),
      ])
      .where('rgi.loi_id', '=', loiId.attributes.value as string)
      .where('rgi.user_id', '=', userId.attributes.value as string)
      .where(
        sql<boolean>`exists (
        select 1 from proximity.incidents i
        where i.incident_id = rgi.incident_id
          and i.status = 'active'
          and (i.ended_at is null or i.ended_at > ${new Date()})
      )`,
      )
      .execute();

    return rows.map(r => {
      const row = r as RgiQueryRow;
      const incident = row.incident_id ?? row.incidentId;
      const distance = row.distance_meters ?? row.distanceMeters;

      if (typeof incident !== 'string' || incident.length === 0 || typeof distance !== 'number') {
        throw new Error('Missing required fields in RGI query result');
      }

      return {
        incidentId: new UUID(incident),
        distanceMeters: distance,
      };
    });
  }

  async create(rgi: CreateReverseGeofenceIndexPayload): Promise<ReverseGeofenceIndex> {
    const insertValuesFull: Insertable<ProximityDatabase['proximity.reverse_geofence_index']> = {
      incident_id: rgi.incidentId.attributes.value as string,
      loi_id: rgi.loiId.attributes.value as string,
      user_id: rgi.userId.attributes.value as string,
      distance_meters: rgi.distanceMeters,
      // Column is NOT NULL; default to now() when not provided
      incident_creation_timestamp: rgi.incidentCreationTimestamp ?? new Date(),
    };

    const [created] = await this._client
      .insertInto('proximity.reverse_geofence_index')
      .values(insertValuesFull)
      .returningAll()
      .execute();

    return PgReverseGeofenceIndexRepository.mapToReverseGeofenceIndex(created);
  }

  async getByUserId(userId: UUID): Promise<ReverseGeofenceIndex[]> {
    const rgiEntries = await this._client
      .selectFrom('proximity.reverse_geofence_index')
      .where('user_id', '=', userId.attributes.value as string)
      .selectAll()
      .orderBy('created_at', 'desc')
      .execute();

    return rgiEntries.map(PgReverseGeofenceIndexRepository.mapToReverseGeofenceIndex);
  }

  async getByIncidentId(incidentId: UUID): Promise<ReverseGeofenceIndex[]> {
    const rgiEntries = await this._client
      .selectFrom('proximity.reverse_geofence_index')
      .where('incident_id', '=', incidentId.attributes.value as string)
      .selectAll()
      .orderBy('created_at', 'desc')
      .execute();

    return rgiEntries.map(PgReverseGeofenceIndexRepository.mapToReverseGeofenceIndex);
  }

  async getByLoiId(loiId: UUID): Promise<ReverseGeofenceIndex[]> {
    const rgiEntries = await this._client
      .selectFrom('proximity.reverse_geofence_index')
      .where('loi_id', '=', loiId.attributes.value as string)
      .selectAll()
      .orderBy('created_at', 'desc')
      .execute();

    return rgiEntries.map(PgReverseGeofenceIndexRepository.mapToReverseGeofenceIndex);
  }

  async deleteByIncidentId(incidentId: UUID): Promise<number> {
    const result = await this._client
      .deleteFrom('proximity.reverse_geofence_index')
      .where('incident_id', '=', incidentId.attributes.value as string)
      .executeTakeFirst();

    return Number(result?.numDeletedRows ?? 0);
  }

  async deleteByLoiId(loiId: UUID): Promise<number> {
    const result = await this._client
      .deleteFrom('proximity.reverse_geofence_index')
      .where('loi_id', '=', loiId.attributes.value as string)
      .executeTakeFirst();

    return Number(result?.numDeletedRows ?? 0);
  }

  async deleteByUserId(userId: UUID): Promise<number> {
    const result = await this._client
      .deleteFrom('proximity.reverse_geofence_index')
      .where('user_id', '=', userId.attributes.value as string)
      .executeTakeFirst();

    return Number(result?.numDeletedRows ?? 0);
  }

  async deleteByLoiAndUser(loiId: UUID, userId: UUID): Promise<number> {
    const result = await this._client
      .deleteFrom('proximity.reverse_geofence_index')
      .where('loi_id', '=', loiId.attributes.value as string)
      .where('user_id', '=', userId.attributes.value as string)
      .executeTakeFirst();
    return Number(result?.numDeletedRows ?? 0);
  }

  private static mapToReverseGeofenceIndex(
    data: Selectable<ProximityDatabase['proximity.reverse_geofence_index']>,
  ): ReverseGeofenceIndex {
    // Be tolerant to potential camelCase transforms from plugins without using `any`
    type RgiRowCamelCase = {
      incidentId?: string;
      loiId?: string;
      userId?: string;
      distanceMeters?: number;
      incidentCreationTimestamp?: Date | null;
      createdAt?: Date;
      updatedAt?: Date | null;
    };

    const row = data as Selectable<ProximityDatabase['proximity.reverse_geofence_index']> &
      RgiRowCamelCase;

    const incidentId = row.incident_id ?? row.incidentId;
    const loiId = row.loi_id ?? row.loiId;
    const userId = row.user_id ?? row.userId;
    const distance = row.distance_meters ?? row.distanceMeters;
    const ict = row.incident_creation_timestamp ?? row.incidentCreationTimestamp ?? null;
    const createdAt = row.created_at ?? row.createdAt;
    // Fallback: if the table doesn't have updated_at, use createdAt
    const updatedAt = row.updated_at ?? row.updatedAt ?? createdAt;

    return {
      incidentId: new UUID(incidentId),
      loiId: new UUID(loiId),
      userId: new UUID(userId),
      distanceMeters: distance,
      incidentCreationTimestamp: ict,
      createdAt,
      updatedAt,
    };
  }

  async replaceForLoiUser(
    loiId: UUID,
    userId: UUID,
    entries: Array<{
      incidentId: UUID;
      distanceMeters: number;
      incidentCreationTimestamp: Date | null;
    }>,
  ): Promise<void> {
    await this._client.transaction().execute(async trx => {
      await trx
        .deleteFrom('proximity.reverse_geofence_index')
        .where('loi_id', '=', loiId.attributes.value as string)
        .where('user_id', '=', userId.attributes.value as string)
        .execute();

      if (entries.length > 0) {
        const rows: Array<Insertable<ProximityDatabase['proximity.reverse_geofence_index']>> =
          entries.map(e => ({
            incident_id: e.incidentId.attributes.value as string,
            loi_id: loiId.attributes.value as string,
            user_id: userId.attributes.value as string,
            // Column is NOT NULL in schema -> default to now() when null provided
            incident_creation_timestamp: e.incidentCreationTimestamp ?? new Date(),
            distance_meters: e.distanceMeters,
          }));
        await trx.insertInto('proximity.reverse_geofence_index').values(rows).execute();
      }
    });
  }

  async replaceForIncident(
    incidentId: UUID,
    entries: Array<{
      loiId: UUID;
      userId: UUID;
      distanceMeters: number;
      incidentCreationTimestamp: Date | null;
    }>,
  ): Promise<void> {
    await this._client.transaction().execute(async trx => {
      await trx
        .deleteFrom('proximity.reverse_geofence_index')
        .where('incident_id', '=', incidentId.attributes.value as string)
        .execute();

      if (entries.length > 0) {
        const now = new Date();
        const rows: Array<Insertable<ProximityDatabase['proximity.reverse_geofence_index']>> =
          entries.map(e => ({
            incident_id: incidentId.attributes.value as string,
            loi_id: e.loiId.attributes.value as string,
            user_id: e.userId.attributes.value as string,
            // Column is NOT NULL in schema -> default to now() when null provided
            incident_creation_timestamp: e.incidentCreationTimestamp ?? now,
            distance_meters: e.distanceMeters,
            created_at: now,
          }));
        await trx.insertInto('proximity.reverse_geofence_index').values(rows).execute();
      }
    });
  }
}
