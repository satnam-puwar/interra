import type { IReverseGeofenceIndexRepository, ReverseGeofenceIndex } from '@domain/interfaces';
import type { ProximityDatabase } from '@infrastructure/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import { sql, type Insertable, type Kysely, type Selectable } from 'kysely';
export class PgReverseGeofenceIndexRepository implements IReverseGeofenceIndexRepository {
  private readonly _client: Kysely<ProximityDatabase>;

  constructor(client: Kysely<ProximityDatabase>) {
    this._client = client;
  }

  async getActiveIncidentsForUser(
    userId: UUID,
  ): Promise<Array<{ incidentId: UUID; distanceMeters: number; loiId: UUID }>> {
    type ActiveRow = { incident_id: string; distance_meters: number; loi_id: string };
    const rows = await this._client
      .selectFrom('proximity.reverse_geofence_index as rgi')
      .innerJoin('proximity.incidents as i', join => join.on(sql`rgi.incident_id = i.incident_id`))
      .select(eb => [
        eb.ref('rgi.incident_id').as('incident_id'),
        eb.ref('rgi.distance_meters').as('distance_meters'),
        eb.ref('rgi.loi_id').as('loi_id'),
      ])
      .where('rgi.user_id', '=', userId.attributes.value as string)
      .where(sql<boolean>`(i.ended_at IS NULL OR i.ended_at > ${new Date()})`)
      .execute();

    return rows.map(r => {
      const rr = r as unknown as ActiveRow;
      return {
        incidentId: new UUID(rr.incident_id),
        distanceMeters: rr.distance_meters,
        loiId: new UUID(rr.loi_id),
      };
    });
  }

  async getIncidentsForLoi(
    loiId: UUID,
    userId: UUID,
  ): Promise<Array<{ incidentId: UUID; distanceMeters: number }>> {
    type LoiRow = { incident_id: string; distance_meters: number };
    const rows = await this._client
      .selectFrom('proximity.reverse_geofence_index as rgi')
      .innerJoin('proximity.incidents as i', join => join.on(sql`rgi.incident_id = i.incident_id`))
      .select(eb => [
        eb.ref('rgi.incident_id').as('incident_id'),
        eb.ref('rgi.distance_meters').as('distance_meters'),
      ])
      .where('rgi.loi_id', '=', loiId.attributes.value as string)
      .where('rgi.user_id', '=', userId.attributes.value as string)
      .where(sql<boolean>`(i.ended_at IS NULL OR i.ended_at > ${new Date()})`)
      .execute();

    return rows.map(r => {
      const rr = r as unknown as LoiRow;
      return {
        incidentId: new UUID(rr.incident_id),
        distanceMeters: rr.distance_meters,
      };
    });
  }

  async create(
    rgi: Omit<ReverseGeofenceIndex, 'createdAt' | 'updatedAt'>,
  ): Promise<ReverseGeofenceIndex> {
    const insertValuesFull: Insertable<ProximityDatabase['proximity.reverse_geofence_index']> = {
      incident_id: rgi.incidentId.attributes.value as string,
      loi_id: rgi.loiId.attributes.value as string,
      user_id: rgi.userId.attributes.value as string,
      distance_meters: rgi.distanceMeters,
      ...(rgi.incidentCreationTimestamp != null
        ? { incident_creation_timestamp: rgi.incidentCreationTimestamp }
        : {}),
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
    return {
      incidentId: new UUID(data.incident_id),
      loiId: new UUID(data.loi_id),
      userId: new UUID(data.user_id),
      distanceMeters: data.distance_meters,
      incidentCreationTimestamp: data.incident_creation_timestamp ?? null,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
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

      for (const e of entries) {
        await trx
          .insertInto('proximity.reverse_geofence_index')
          .values({
            incident_id: e.incidentId.attributes.value as string,
            loi_id: loiId.attributes.value as string,
            user_id: userId.attributes.value as string,
            incident_creation_timestamp: e.incidentCreationTimestamp ?? new Date(),
            distance_meters: e.distanceMeters,
            created_at: new Date(),
          })
          .execute();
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

      for (const e of entries) {
        await trx
          .insertInto('proximity.reverse_geofence_index')
          .values({
            incident_id: incidentId.attributes.value as string,
            loi_id: e.loiId.attributes.value as string,
            user_id: e.userId.attributes.value as string,
            incident_creation_timestamp: e.incidentCreationTimestamp ?? new Date(),
            distance_meters: e.distanceMeters,
            created_at: new Date(),
          })
          .execute();
      }
    });
  }
}
