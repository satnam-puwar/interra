import { sql } from 'kysely';
import type { Kysely, SqlBool } from 'kysely';
import type { ProximityDatabase } from '../../infrastructure/database/database.js';
import type {
  IIncidentPerimeterService,
  IncidentWithinPerimeter,
} from '../../domain/interfaces/incident-perimeter.interface.js';
import type {
  IReverseGeofenceService,
  ReverseGeofenceIncidentForLoi,
} from '../../domain/interfaces/reverse-geofence.interface.js';
import type { IRGIIndexService } from '../../domain/interfaces/rgi-index.interface.js';
import type { IIncidentRGIReindexService } from '../../domain/interfaces/incident-rgi-reindex.interface.js';
import { UUID } from '@intterra/shared-domain/value-objects';

export class IncidentPerimeterService implements IIncidentPerimeterService {
  constructor(private readonly db: Kysely<ProximityDatabase>) {}

  async findIncidentsWithinPerimeter(
    lat: number,
    lon: number,
    radiusMeters: number,
  ): Promise<IncidentWithinPerimeter[]> {
    const point = `POINT(${lon} ${lat})`;

    const incidents = await this.db
      .selectFrom('proximity.incidents as i')
      .select(_eb => [
        'i.incidentId',
        sql<number>`ST_Distance(i.location, ST_GeogFromText(${point}))`.as('distance'),
      ])
      .where(eb => eb.or([eb('i.endedAt', 'is', null), eb('i.endedAt', '>', new Date())]))
      .where(sql<SqlBool>`ST_DWithin(i.location, ST_GeogFromText(${point}), ${radiusMeters})`)
      .execute();

    return incidents.map(incident => ({
      incidentId: new UUID(incident.incidentId),
      distanceMeters: Math.round(incident.distance),
    } satisfies IncidentWithinPerimeter));
  }

  async findRecentIncidentsWithinPerimeter(
    lat: number,
    lon: number,
    radiusMeters: number,
    since: Date,
  ): Promise<IncidentWithinPerimeter[]> {
    const point = `POINT(${lon} ${lat})`;

    const incidents = await this.db
      .selectFrom('proximity.incidents as i')
      .select(_eb => [
        'i.incidentId',
        sql<number>`ST_Distance(i.location, ST_GeogFromText(${point}))`.as('distance'),
      ])
      .where(eb => eb.or([eb('i.endedAt', 'is', null), eb('i.endedAt', '>', new Date())]))
      .where(sql<SqlBool>`ST_DWithin(i.location, ST_GeogFromText(${point}), ${radiusMeters})`)
      .where('i.incidentCreationTimestamp', '>', since)
      .execute();

    return incidents.map(incident => ({
      incidentId: new UUID(incident.incidentId),
      distanceMeters: Math.round(incident.distance),
    } satisfies IncidentWithinPerimeter));
  }
}

export class ReverseGeofenceService implements IReverseGeofenceService {
  constructor(private readonly db: Kysely<ProximityDatabase>) {}

  async findActiveIncidentsForUser(userId: UUID): Promise<
    Array<{
      incidentId: UUID;
      distanceMeters: number;
      loiId: UUID;
    }>
  > {
    const incidents = await this.db
      .selectFrom('proximity.reverse_geofence_index as rgi')
      .innerJoin('proximity.incidents as i', 'rgi.incidentId', 'i.incidentId')
      .select(['rgi.incidentId', 'rgi.distanceMeters', 'rgi.loiId'])
      .where('rgi.userId', '=', userId.attributes.value as string)
      .where(eb => eb.or([eb('i.endedAt', 'is', null), eb('i.endedAt', '>', new Date())]))
      .execute();

    return incidents.map(row => ({
      incidentId: new UUID(row.incidentId),
      distanceMeters: row.distanceMeters,
      loiId: new UUID(row.loiId),
    }));
  }

  async findIncidentsForLoi(
    loiId: UUID,
    userId: UUID,
  ): Promise<ReverseGeofenceIncidentForLoi[]> {
    const incidents = await this.db
      .selectFrom('proximity.reverse_geofence_index as rgi')
      .innerJoin('proximity.incidents as i', 'rgi.incidentId', 'i.incidentId')
      .select(['rgi.incidentId', 'rgi.distanceMeters'])
      .where('rgi.loiId', '=', loiId.attributes.value as string)
      .where('rgi.userId', '=', userId.attributes.value as string)
      .where(eb => eb.or([eb('i.endedAt', 'is', null), eb('i.endedAt', '>', new Date())]))
      .execute();

    return incidents.map(row => ({
      incidentId: new UUID(row.incidentId),
      distanceMeters: row.distanceMeters,
    })) as ReverseGeofenceIncidentForLoi[];
  }
}

export class RGIIndexService implements IRGIIndexService {
  constructor(private readonly db: Kysely<ProximityDatabase>) {}

  async computeIncidentsForLoi(
    loiId: UUID,
    userId: UUID,
    lat: number,
    lon: number,
    radiusMeters: number,
  ): Promise<void> {
    const loiPoint = `POINT(${lon} ${lat})`;

    // Find all active incidents within the LOI radius
    const incidents = await this.db
      .selectFrom('proximity.incidents as i')
      .select(_eb => [
        'i.incidentId',
        'i.incidentCreationTimestamp',
        sql<number>`ST_Distance(i.location, ST_GeogFromText(${loiPoint}))`.as('distance'),
      ])
      .where(eb => eb.or([eb('i.endedAt', 'is', null), eb('i.endedAt', '>', new Date())]))
      .where(sql<SqlBool>`ST_DWithin(i.location, ST_GeogFromText(${loiPoint}), ${radiusMeters})`)
      .execute();

    // Wrap the rebuild in a transaction to ensure atomicity
    await this.db.transaction().execute(async trx => {
      // Delete existing RGI entries for this LOI/user combination to clear stale data
      await trx
        .deleteFrom('proximity.reverse_geofence_index')
        .where('loiId', '=', loiId.attributes.value as string)
        .where('userId', '=', userId.attributes.value as string)
        .execute();

      // Insert newly computed RGI entries
      for (const incident of incidents) {
        if (incident.distance <= radiusMeters) {
          await trx
            .insertInto('proximity.reverse_geofence_index')
            .values({
              incidentId: incident.incidentId,
              loiId: loiId.attributes.value as string,
              userId: userId.attributes.value as string,
              incidentCreationTimestamp: incident.incidentCreationTimestamp,
              distanceMeters: Math.round(incident.distance),
              createdAt: new Date(),
            })
            .execute();
        }
      }
    });
  }
}

export class IncidentRGIReindexService implements IIncidentRGIReindexService {
  constructor(private readonly db: Kysely<ProximityDatabase>) {}

  async rebuildRGIForIncident(incidentId: UUID): Promise<void> {
    // Get incident details
    const incident = await this.db
      .selectFrom('proximity.incidents')
      .selectAll()
      .where('incidentId', '=', incidentId.attributes.value as string)
      .executeTakeFirst();

    if (!incident) {
      throw new Error(`Incident not found: ${incidentId.attributes.value}`);
    }

    // Remove existing RGI entries
    await this.db
      .deleteFrom('proximity.reverse_geofence_index')
      .where('incidentId', '=', incidentId.attributes.value as string)
      .execute();

    // Use incident.location WKT directly to compute distances against LOIs
    const incidentPointWkt = incident.location as unknown as string;

    const lois = await this.db
      .selectFrom('proximity.locations_of_interest as loi')
      .select(_eb => [
        'loi.loiId',
        'loi.userId',
        'loi.radiusMeters',
        sql<number>`ST_Distance(loi.location, ST_GeogFromText(${incidentPointWkt}))`.as('distance'),
      ])
      .where('loi.enabled', '=', true)
      .where(
        sql<SqlBool>`ST_DWithin(loi.location, ST_GeogFromText(${incidentPointWkt}), ${incident.radiusMeters})`,
      )
      .execute();

    // Create new RGI entries
    for (const loi of lois) {
      if (loi.distance <= loi.radiusMeters) {
        await this.db
          .insertInto('proximity.reverse_geofence_index')
          .values({
            incidentId: incident.incidentId,
            loiId: loi.loiId,
            userId: loi.userId,
            incidentCreationTimestamp: incident.incidentCreationTimestamp,
            distanceMeters: Math.round(loi.distance),
            createdAt: new Date(),
          })
          .execute();
      }
    }
  }
}
