import { type Kysely, type Selectable } from 'kysely';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { ProximityDatabase } from '../database/database.js';
import type {
  IReverseGeofenceIndexRepository,
  ReverseGeofenceIndex,
} from '../../domain/interfaces/index.js';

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
      .innerJoin('proximity.incidents as i', 'rgi.incidentId', 'i.incidentId')
      .select(['rgi.incidentId', 'rgi.distanceMeters', 'rgi.loiId'])
      .where('rgi.userId', '=', userId.attributes.value as string)
      .where(eb => eb.or([eb('i.endedAt', 'is', null), eb('i.endedAt', '>', new Date())]))
      .execute();

    return rows.map(r => ({
      incidentId: new UUID(r.incidentId as unknown as string),
      distanceMeters: r.distanceMeters,
      loiId: new UUID(r.loiId as unknown as string),
    }));
  }

  async getIncidentsForLoi(
    loiId: UUID,
    userId: UUID,
  ): Promise<Array<{ incidentId: UUID; distanceMeters: number }>> {
    const rows = await this._client
      .selectFrom('proximity.reverse_geofence_index as rgi')
      .innerJoin('proximity.incidents as i', 'rgi.incidentId', 'i.incidentId')
      .select(['rgi.incidentId', 'rgi.distanceMeters'])
      .where('rgi.loiId', '=', loiId.attributes.value as string)
      .where('rgi.userId', '=', userId.attributes.value as string)
      .where(eb => eb.or([eb('i.endedAt', 'is', null), eb('i.endedAt', '>', new Date())]))
      .execute();

    return rows.map(r => ({
      incidentId: new UUID(r.incidentId as unknown as string),
      distanceMeters: r.distanceMeters,
    }));
  }

  async create(
    rgi: Omit<ReverseGeofenceIndex, 'createdAt' | 'updatedAt'>,
  ): Promise<ReverseGeofenceIndex> {
    const [created] = await this._client
      .insertInto('proximity.reverse_geofence_index')
      .values({
        incidentId: rgi.incidentId.attributes.value as string,
        loiId: rgi.loiId.attributes.value as string,
        userId: rgi.userId.attributes.value as string,
        distanceMeters: rgi.distanceMeters,
        incidentCreationTimestamp: new Date(),
      })
      .returningAll()
      .execute();

    return PgReverseGeofenceIndexRepository.mapToReverseGeofenceIndex(created);
  }

  async getByUserId(userId: UUID): Promise<ReverseGeofenceIndex[]> {
    const rgiEntries = await this._client
      .selectFrom('proximity.reverse_geofence_index')
      .where('userId', '=', userId.attributes.value as string)
      .selectAll()
      .orderBy('createdAt', 'desc')
      .execute();

    return rgiEntries.map(PgReverseGeofenceIndexRepository.mapToReverseGeofenceIndex);
  }

  async getByIncidentId(incidentId: UUID): Promise<ReverseGeofenceIndex[]> {
    const rgiEntries = await this._client
      .selectFrom('proximity.reverse_geofence_index')
      .where('incidentId', '=', incidentId.attributes.value as string)
      .selectAll()
      .orderBy('createdAt', 'desc')
      .execute();

    return rgiEntries.map(PgReverseGeofenceIndexRepository.mapToReverseGeofenceIndex);
  }

  async getByLoiId(loiId: UUID): Promise<ReverseGeofenceIndex[]> {
    const rgiEntries = await this._client
      .selectFrom('proximity.reverse_geofence_index')
      .where('loiId', '=', loiId.attributes.value as string)
      .selectAll()
      .orderBy('createdAt', 'desc')
      .execute();

    return rgiEntries.map(PgReverseGeofenceIndexRepository.mapToReverseGeofenceIndex);
  }

  async deleteByIncidentId(incidentId: UUID): Promise<number> {
    const result = await this._client
      .deleteFrom('proximity.reverse_geofence_index')
      .where('incidentId', '=', incidentId.attributes.value as string)
      .execute();

    return result.length;
  }

  async deleteByLoiId(loiId: UUID): Promise<number> {
    const result = await this._client
      .deleteFrom('proximity.reverse_geofence_index')
      .where('loiId', '=', loiId.attributes.value as string)
      .execute();

    return result.length;
  }

  async deleteByUserId(userId: UUID): Promise<number> {
    const result = await this._client
      .deleteFrom('proximity.reverse_geofence_index')
      .where('userId', '=', userId.attributes.value as string)
      .execute();

    return result.length;
  }

  async deleteByLoiAndUser(loiId: UUID, userId: UUID): Promise<number> {
    const result = await this._client
      .deleteFrom('proximity.reverse_geofence_index')
      .where('loiId', '=', loiId.attributes.value as string)
      .where('userId', '=', userId.attributes.value as string)
      .execute();
    return result.length;
  }

  private static mapToReverseGeofenceIndex(
    data: Selectable<ProximityDatabase['proximity.reverse_geofence_index']>,
  ): ReverseGeofenceIndex {
    return {
      incidentId: new UUID(data.incidentId),
      loiId: new UUID(data.loiId),
      userId: new UUID(data.userId),
      distanceMeters: data.distanceMeters,
      createdAt: data.createdAt,
      updatedAt: data.createdAt,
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
        .where('loiId', '=', loiId.attributes.value as string)
        .where('userId', '=', userId.attributes.value as string)
        .execute();

      for (const e of entries) {
        await trx
          .insertInto('proximity.reverse_geofence_index')
          .values({
            incidentId: e.incidentId.attributes.value as string,
            loiId: loiId.attributes.value as string,
            userId: userId.attributes.value as string,
            incidentCreationTimestamp: e.incidentCreationTimestamp ?? new Date(),
            distanceMeters: e.distanceMeters,
            createdAt: new Date(),
          })
          .execute();
      }
    });
  }
}
