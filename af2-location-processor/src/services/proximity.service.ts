import { sql, SqlBool, ExpressionBuilder } from 'kysely';
import { DatabaseService } from './database.service.js';

export class IncidentPerimeterService {
  constructor(private databaseService: DatabaseService) {}

  async findIncidentsWithinPerimeter(
    lat: number,
    lon: number,
    radiusMeters: number,
  ): Promise<Array<{ incidentId: string; distanceMeters: number }>> {
    const point = `POINT(${lon} ${lat})`;

    const incidents = await this.databaseService.readDb
      .selectFrom('proximity.incidents as i')
      .select(eb => [
        'i.incidentId',
        sql<number>`ST_Distance(i.location, ST_GeogFromText(${point}))`.as('distance'),
      ])
      .where(eb => eb.or([eb('i.endedAt', 'is', null), eb('i.endedAt', '>', new Date())]))
      .where(sql<SqlBool>`ST_DWithin(i.location, ST_GeogFromText(${point}), ${radiusMeters})`)
      .execute();

    return incidents.map(incident => ({
      incidentId: incident.incidentId,
      distanceMeters: Math.round(incident.distance),
    }));
  }
}

export class ReverseGeofenceService {
  constructor(private databaseService: DatabaseService) {}

  async findActiveIncidentsForUser(userId: string): Promise<
    Array<{
      incidentId: string;
      distanceMeters: number;
      loiId: string;
    }>
  > {
    const incidents = await this.databaseService.readDb
      .selectFrom('proximity.reverse_geofence_index as rgi')
      .innerJoin('proximity.incidents as i', 'rgi.incidentId', 'i.incidentId')
      .select(['rgi.incidentId', 'rgi.distanceMeters', 'rgi.loiId'])
      .where('rgi.userId', '=', userId)
      .where(eb => eb.or([eb('i.endedAt', 'is', null), eb('i.endedAt', '>', new Date())]))
      .execute();

    return incidents;
  }

  async findIncidentsForLoi(
    loiId: string,
    userId: string,
  ): Promise<
    Array<{
      incidentId: string;
      distanceMeters: number;
    }>
  > {
    const incidents = await this.databaseService.readDb
      .selectFrom('proximity.reverse_geofence_index as rgi')
      .innerJoin('proximity.incidents as i', 'rgi.incidentId', 'i.incidentId')
      .select(['rgi.incidentId', 'rgi.distanceMeters'])
      .where('rgi.loiId', '=', loiId)
      .where('rgi.userId', '=', userId)
      .where(eb => eb.or([eb('i.endedAt', 'is', null), eb('i.endedAt', '>', new Date())]))
      .execute();

    return incidents;
  }
}

export class RGIIndexService {
  constructor(private databaseService: DatabaseService) {}

  async computeIncidentsForLoi(
    loiId: string,
    userId: string,
    lat: number,
    lon: number,
    radiusMeters: number,
  ): Promise<void> {
    const loiPoint = `POINT(${lon} ${lat})`;

    // Find all active incidents within the LOI radius
    const incidents = await this.databaseService.readDb
      .selectFrom('proximity.incidents as i')
      .select(eb => [
        'i.incidentId',
        'i.incidentCreationTimestamp',
        sql<number>`ST_Distance(i.location, ST_GeogFromText(${loiPoint}))`.as('distance'),
      ])
      .where(eb => eb.or([eb('i.endedAt', 'is', null), eb('i.endedAt', '>', new Date())]))
      .where(sql<SqlBool>`ST_DWithin(i.location, ST_GeogFromText(${loiPoint}), ${radiusMeters})`)
      .execute();

    // Wrap the rebuild in a transaction to ensure atomicity
    await this.databaseService.db.transaction().execute(async (trx) => {
      // Delete existing RGI entries for this LOI/user combination to clear stale data
      await trx
        .deleteFrom('proximity.reverse_geofence_index')
        .where('loiId', '=', loiId)
        .where('userId', '=', userId)
        .execute();

      // Insert newly computed RGI entries
      for (const incident of incidents) {
        if (incident.distance <= radiusMeters) {
          await trx
            .insertInto('proximity.reverse_geofence_index')
            .values({
              incidentId: incident.incidentId,
              loiId: loiId,
              userId: userId,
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

export class IncidentRGIReindexService {
  constructor(private databaseService: DatabaseService) {}

  async rebuildRGIForIncident(incidentId: string): Promise<void> {
    // Get incident details
    const incident = await this.databaseService.readDb
      .selectFrom('proximity.incidents')
      .selectAll()
      .where('incidentId', '=', incidentId)
      .executeTakeFirst();

    if (!incident) {
      throw new Error(`Incident not found: ${incidentId}`);
    }

    // Remove existing RGI entries
    await this.databaseService.db
      .deleteFrom('proximity.reverse_geofence_index')
      .where('incidentId', '=', incidentId)
      .execute();

    // Find all enabled LOIs within incident radius
    const incidentPoint = `POINT(${incident.location.coordinates[0]} ${incident.location.coordinates[1]})`;

    const lois = await this.databaseService.readDb
      .selectFrom('proximity.locations_of_interest as loi')
      .select(eb => [
        'loi.loiId',
        'loi.userId',
        'loi.radiusMeters',
        sql<number>`ST_Distance(loi.location, ST_GeogFromText(${incidentPoint}))`.as('distance'),
      ])
      .where('loi.enabled', '=', true)
      .where(
        sql<SqlBool>`ST_DWithin(loi.location, ST_GeogFromText(${incidentPoint}), ${incident.radiusMeters})`,
      )
      .execute();

    // Create new RGI entries
    for (const loi of lois) {
      if (loi.distance <= loi.radiusMeters) {
        await this.databaseService.db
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
