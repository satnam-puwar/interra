import type {
  IReverseGeofenceIndexRepository,
  CreateReverseGeofenceIndexPayload,
} from '@domain/interfaces';
import { ReverseGeofenceIndex } from '@domain/entities';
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
        eb.ref('rgi.incidentId').as('incident_id'),
        eb.ref('rgi.distanceMeters').as('distance_meters'),
        eb.ref('rgi.loiId').as('loi_id'),
      ])
      .where('rgi.userId', '=', userId.attributes.value)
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
        eb.ref('rgi.incidentId').as('incident_id'),
        eb.ref('rgi.distanceMeters').as('distance_meters'),
      ])
      .where('rgi.loiId', '=', loiId.attributes.value)
      .where('rgi.userId', '=', userId.attributes.value)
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
    // Extract UUID values upfront
    const incidentIdValue = rgi.incidentId.attributes.value;
    const loiIdValue = rgi.loiId.attributes.value;
    const userIdValue = rgi.userId.attributes.value;

    // Build clean values object
    const insertValuesFull: Insertable<ProximityDatabase['proximity.reverse_geofence_index']> = {
      incidentId: incidentIdValue,
      loiId: loiIdValue,
      userId: userIdValue,
      distanceMeters: rgi.distanceMeters,
      // Column is NOT NULL; default to now() when not provided
      incidentCreationTimestamp: rgi.incidentCreationTimestamp ?? new Date(),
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
      .where('userId', '=', userId.attributes.value)
      .selectAll()
      .orderBy('createdAt', 'desc')
      .execute();

    return rgiEntries.map(PgReverseGeofenceIndexRepository.mapToReverseGeofenceIndex);
  }

  async getByIncidentId(incidentId: UUID): Promise<ReverseGeofenceIndex[]> {
    const rgiEntries = await this._client
      .selectFrom('proximity.reverse_geofence_index')
      .where('incidentId', '=', incidentId.attributes.value)
      .selectAll()
      .orderBy('createdAt', 'desc')
      .execute();

    return rgiEntries.map(PgReverseGeofenceIndexRepository.mapToReverseGeofenceIndex);
  }

  async getByLoiId(loiId: UUID): Promise<ReverseGeofenceIndex[]> {
    const rgiEntries = await this._client
      .selectFrom('proximity.reverse_geofence_index')
      .where('loiId', '=', loiId.attributes.value)
      .selectAll()
      .orderBy('createdAt', 'desc')
      .execute();

    return rgiEntries.map(PgReverseGeofenceIndexRepository.mapToReverseGeofenceIndex);
  }

  async deleteByIncidentId(incidentId: UUID): Promise<number> {
    const result = await this._client
      .deleteFrom('proximity.reverse_geofence_index')
      .where('incidentId', '=', incidentId.attributes.value)
      .executeTakeFirst();

    return Number(result?.numDeletedRows ?? 0);
  }

  async deleteByLoiId(loiId: UUID): Promise<number> {
    const result = await this._client
      .deleteFrom('proximity.reverse_geofence_index')
      .where('loiId', '=', loiId.attributes.value)
      .executeTakeFirst();

    return Number(result?.numDeletedRows ?? 0);
  }

  async deleteByUserId(userId: UUID): Promise<number> {
    const result = await this._client
      .deleteFrom('proximity.reverse_geofence_index')
      .where('userId', '=', userId.attributes.value)
      .executeTakeFirst();

    return Number(result?.numDeletedRows ?? 0);
  }

  async deleteByLoiAndUser(loiId: UUID, userId: UUID): Promise<number> {
    const result = await this._client
      .deleteFrom('proximity.reverse_geofence_index')
      .where('loiId', '=', loiId.attributes.value)
      .where('userId', '=', userId.attributes.value)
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

    const incidentId = row.incidentId!;
    const loiId = row.loiId!;
    const userId = row.userId!;
    const distance = row.distanceMeters!;
    const ict = row.incidentCreationTimestamp ?? null;
    const createdAt = row.createdAt!;
    // Fallback: if the table doesn't have updated_at, use createdAt
    const updatedAt = row.updatedAt ?? createdAt;

    return ReverseGeofenceIndex.fromRepository({
      incidentId: new UUID(incidentId),
      loiId: new UUID(loiId),
      userId: new UUID(userId),
      distanceMeters: distance,
      incidentCreationTimestamp: ict,
      createdAt,
      updatedAt,
    });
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
        .where('loiId', '=', loiId.attributes.value)
        .where('userId', '=', userId.attributes.value)
        .execute();

      if (entries.length > 0) {
        const rows: Array<Insertable<ProximityDatabase['proximity.reverse_geofence_index']>> =
          entries.map(e => ({
            incidentId: e.incidentId.attributes.value,
            loiId: loiId.attributes.value,
            userId: userId.attributes.value,
            // Column is NOT NULL in schema -> default to now() when null provided
            incidentCreationTimestamp: e.incidentCreationTimestamp ?? new Date(),
            distanceMeters: e.distanceMeters,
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
        .where('incidentId', '=', incidentId.attributes.value)
        .execute();

      if (entries.length > 0) {
        const now = new Date();
        const rows: Array<Insertable<ProximityDatabase['proximity.reverse_geofence_index']>> =
          entries.map(e => ({
            incidentId: incidentId.attributes.value,
            loiId: e.loiId.attributes.value,
            userId: e.userId.attributes.value,
            // Column is NOT NULL in schema -> default to now() when null provided
            incidentCreationTimestamp: e.incidentCreationTimestamp ?? now,
            distanceMeters: e.distanceMeters,
            createdAt: now,
          }));
        await trx.insertInto('proximity.reverse_geofence_index').values(rows).execute();
      }
    });
  }
}
