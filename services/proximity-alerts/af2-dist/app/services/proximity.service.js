"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.IncidentRGIReindexService = exports.RGIIndexService = exports.ReverseGeofenceService = exports.IncidentPerimeterService = void 0;
const kysely_1 = require("kysely");
class IncidentPerimeterService {
    db;
    constructor(db) {
        this.db = db;
    }
    async findIncidentsWithinPerimeter(lat, lon, radiusMeters) {
        const point = `POINT(${lon} ${lat})`;
        const incidents = await this.db
            .selectFrom('proximity.incidents as i')
            .select(_eb => [
            'i.incidentId',
            (0, kysely_1.sql) `ST_Distance(i.location, ST_GeogFromText(${point}))`.as('distance'),
        ])
            .where(eb => eb.or([eb('i.endedAt', 'is', null), eb('i.endedAt', '>', new Date())]))
            .where((0, kysely_1.sql) `ST_DWithin(i.location, ST_GeogFromText(${point}), ${radiusMeters})`)
            .execute();
        return incidents.map(incident => ({
            incidentId: incident.incidentId,
            distanceMeters: Math.round(incident.distance),
        }));
    }
}
exports.IncidentPerimeterService = IncidentPerimeterService;
class ReverseGeofenceService {
    db;
    constructor(db) {
        this.db = db;
    }
    async findActiveIncidentsForUser(userId) {
        const incidents = await this.db
            .selectFrom('proximity.reverse_geofence_index as rgi')
            .innerJoin('proximity.incidents as i', 'rgi.incidentId', 'i.incidentId')
            .select(['rgi.incidentId', 'rgi.distanceMeters', 'rgi.loiId'])
            .where('rgi.userId', '=', userId)
            .where(eb => eb.or([eb('i.endedAt', 'is', null), eb('i.endedAt', '>', new Date())]))
            .execute();
        return incidents;
    }
    async findIncidentsForLoi(loiId, userId) {
        const incidents = await this.db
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
exports.ReverseGeofenceService = ReverseGeofenceService;
class RGIIndexService {
    db;
    constructor(db) {
        this.db = db;
    }
    async computeIncidentsForLoi(loiId, userId, lat, lon, radiusMeters) {
        const loiPoint = `POINT(${lon} ${lat})`;
        // Find all active incidents within the LOI radius
        const incidents = await this.db
            .selectFrom('proximity.incidents as i')
            .select(_eb => [
            'i.incidentId',
            'i.incidentCreationTimestamp',
            (0, kysely_1.sql) `ST_Distance(i.location, ST_GeogFromText(${loiPoint}))`.as('distance'),
        ])
            .where(eb => eb.or([eb('i.endedAt', 'is', null), eb('i.endedAt', '>', new Date())]))
            .where((0, kysely_1.sql) `ST_DWithin(i.location, ST_GeogFromText(${loiPoint}), ${radiusMeters})`)
            .execute();
        // Wrap the rebuild in a transaction to ensure atomicity
        await this.db.transaction().execute(async (trx) => {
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
exports.RGIIndexService = RGIIndexService;
class IncidentRGIReindexService {
    db;
    constructor(db) {
        this.db = db;
    }
    async rebuildRGIForIncident(incidentId) {
        // Get incident details
        const incident = await this.db
            .selectFrom('proximity.incidents')
            .selectAll()
            .where('incidentId', '=', incidentId)
            .executeTakeFirst();
        if (!incident) {
            throw new Error(`Incident not found: ${incidentId}`);
        }
        // Remove existing RGI entries
        await this.db
            .deleteFrom('proximity.reverse_geofence_index')
            .where('incidentId', '=', incidentId)
            .execute();
        // Use incident.location WKT directly to compute distances against LOIs
        const incidentPointWkt = incident.location;
        const lois = await this.db
            .selectFrom('proximity.locations_of_interest as loi')
            .select(_eb => [
            'loi.loiId',
            'loi.userId',
            'loi.radiusMeters',
            (0, kysely_1.sql) `ST_Distance(loi.location, ST_GeogFromText(${incidentPointWkt}))`.as('distance'),
        ])
            .where('loi.enabled', '=', true)
            .where((0, kysely_1.sql) `ST_DWithin(loi.location, ST_GeogFromText(${incidentPointWkt}), ${incident.radiusMeters})`)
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
exports.IncidentRGIReindexService = IncidentRGIReindexService;
