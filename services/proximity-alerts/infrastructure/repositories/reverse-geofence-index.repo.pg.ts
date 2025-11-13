import type { IReverseGeofenceIndexRepository } from '@domain/repositories';
import type { CreateReverseGeofenceIndexPayload } from '@domain/interfaces/reverse-geofence-service';
import { ReverseGeofenceIndex, type ReverseGeofenceIndexAttributes } from '@domain/entities';
import type { ProximityDatabase } from '@infrastructure/database';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { EntityMetadata } from '@intterra/shared-domain/entities';
import { BadValueError } from '@intterra/errors';
import { sql, type Kysely, type Selectable } from 'kysely';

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
      .select(['rgi.incidentId', 'rgi.distanceMeters', 'rgi.loiId'])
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

    return rows.map(r => ({
      incidentId: new UUID(r.incidentId),
      distanceMeters: r.distanceMeters,
      loiId: new UUID(r.loiId),
    }));
  }

  async getIncidentsForLoi(loiId: UUID, userId: UUID): Promise<Array<{ incidentId: UUID; distanceMeters: number }>> {
    const rows = await this._client
      .selectFrom('proximity.reverse_geofence_index as rgi')
      .select(['rgi.incidentId', 'rgi.distanceMeters'])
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

    return rows.map(r => ({
      incidentId: new UUID(r.incidentId),
      distanceMeters: r.distanceMeters,
    }));
  }

  async create(rgi: CreateReverseGeofenceIndexPayload): Promise<ReverseGeofenceIndex> {
    const userIdValue = rgi.userId.attributes.value;
    const [created] = await this._client
      .insertInto('proximity.reverse_geofence_index')
      .values({
        incidentId: rgi.incidentId.attributes.value,
        loiId: rgi.loiId.attributes.value,
        userId: userIdValue,
        distanceMeters: rgi.distanceMeters,
        incidentCreationTimestamp: rgi.incidentCreationTimestamp,
        createdBy: userIdValue,
        updatedBy: userIdValue,
      })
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
    if (data.distanceMeters < 0) {
      throw new BadValueError('distanceMeters cannot be negative');
    }

    const attributes: ReverseGeofenceIndexAttributes = {
      incidentId: new UUID(data.incidentId),
      loiId: new UUID(data.loiId),
      userId: new UUID(data.userId),
      distanceMeters: data.distanceMeters,
      incidentCreationTimestamp:
        data.incidentCreationTimestamp === null ? undefined : (data.incidentCreationTimestamp ?? undefined),
    };

    const metadata: EntityMetadata = {
      createdAt: data.createdAt,
      updatedAt: data.updatedAt ?? data.createdAt,
      createdBy: new UUID(data.createdBy),
      updatedBy: new UUID(data.updatedBy),
    };

    return new ReverseGeofenceIndex(attributes, metadata);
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
        const now = new Date();
        const userIdValue = userId.attributes.value;
        const rows = entries.map(e => ({
          incidentId: e.incidentId.attributes.value,
          loiId: loiId.attributes.value,
          userId: userIdValue,
          incidentCreationTimestamp: e.incidentCreationTimestamp ?? now,
          distanceMeters: e.distanceMeters,
          createdAt: now,
          createdBy: userIdValue,
          updatedBy: userIdValue,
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
        const rows = entries.map(e => {
          const userIdValue = e.userId.attributes.value;
          return {
            incidentId: incidentId.attributes.value,
            loiId: e.loiId.attributes.value,
            userId: userIdValue,
            incidentCreationTimestamp: e.incidentCreationTimestamp ?? now,
            distanceMeters: e.distanceMeters,
            createdAt: now,
            createdBy: userIdValue,
            updatedBy: userIdValue,
          };
        });
        await trx.insertInto('proximity.reverse_geofence_index').values(rows).execute();
      }
    });
  }
}
