"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const proximity_service_ts_1 = require("./proximity.service.ts");
const trx = {
    deleteFrom: vitest_1.vi.fn().mockReturnThis(),
    where: vitest_1.vi.fn().mockReturnThis(),
    execute: vitest_1.vi.fn(async () => Promise.resolve()),
    insertInto: vitest_1.vi.fn().mockReturnThis(),
    values: vitest_1.vi.fn().mockReturnThis(),
};
function makeDb() {
    return {
        selectFrom: vitest_1.vi.fn().mockReturnThis(),
        innerJoin: vitest_1.vi.fn().mockReturnThis(),
        select: vitest_1.vi.fn().mockReturnThis(),
        selectAll: vitest_1.vi.fn().mockReturnThis(),
        where: vitest_1.vi.fn().mockReturnThis(),
        execute: vitest_1.vi.fn(async () => Promise.resolve([])),
        executeTakeFirst: vitest_1.vi.fn(async () => Promise.resolve(undefined)),
        transaction: vitest_1.vi.fn().mockReturnValue({
            execute: vitest_1.vi.fn(async (cb) => Promise.resolve(cb(trx))),
        }),
        deleteFrom: vitest_1.vi.fn().mockReturnThis(),
        insertInto: vitest_1.vi.fn().mockReturnThis(),
        values: vitest_1.vi.fn().mockReturnThis(),
    };
}
(0, vitest_1.describe)('Proximity services', () => {
    let db;
    (0, vitest_1.beforeEach)(() => {
        vitest_1.vi.clearAllMocks();
        db = makeDb();
    });
    (0, vitest_1.it)('IncidentPerimeterService returns mapped incidents with rounded distance', async () => {
        db.execute = vitest_1.vi.fn(async () => Promise.resolve([{ incidentId: 'i1', distance: 123.6 }]));
        const svc = new proximity_service_ts_1.IncidentPerimeterService(db);
        const res = await svc.findIncidentsWithinPerimeter(1, 2, 100);
        (0, vitest_1.expect)(res).toEqual([{ incidentId: 'i1', distanceMeters: 124 }]);
    });
    (0, vitest_1.it)('ReverseGeofenceService finds active incidents for user', async () => {
        db.execute = vitest_1.vi.fn(async () => Promise.resolve([{ incidentId: 'i1', distanceMeters: 10, loiId: 'l1' }]));
        const svc = new proximity_service_ts_1.ReverseGeofenceService(db);
        const res = await svc.findActiveIncidentsForUser('u1');
        (0, vitest_1.expect)(res).toEqual([{ incidentId: 'i1', distanceMeters: 10, loiId: 'l1' }]);
    });
    (0, vitest_1.it)('ReverseGeofenceService finds incidents for LOI', async () => {
        db.execute = vitest_1.vi.fn(async () => Promise.resolve([{ incidentId: 'i1', distanceMeters: 10 }]));
        const svc = new proximity_service_ts_1.ReverseGeofenceService(db);
        const res = await svc.findIncidentsForLoi('l1', 'u1');
        (0, vitest_1.expect)(res).toEqual([{ incidentId: 'i1', distanceMeters: 10 }]);
    });
    (0, vitest_1.it)('RGIIndexService computes and inserts entries inside tx', async () => {
        db.execute = vitest_1.vi.fn(async () => Promise.resolve([{ incidentId: 'i1', incidentCreationTimestamp: new Date(), distance: 50 }]));
        const svc = new proximity_service_ts_1.RGIIndexService(db);
        await svc.computeIncidentsForLoi('l1', 'u1', 1, 2, 100);
        (0, vitest_1.expect)(trx.deleteFrom).toHaveBeenCalledWith('proximity.reverse_geofence_index');
        (0, vitest_1.expect)(trx.insertInto).toHaveBeenCalledWith('proximity.reverse_geofence_index');
    });
    (0, vitest_1.it)('IncidentRGIReindexService rebuilds for incident', async () => {
        db.executeTakeFirst = vitest_1.vi.fn(async () => Promise.resolve({
            incidentId: 'i1',
            location: 'POINT(0 0)',
            incidentCreationTimestamp: new Date(),
            radiusMeters: 100,
        }));
        db.execute = vitest_1.vi.fn(async () => Promise.resolve([{ loiId: 'l1', userId: 'u1', radiusMeters: 200, distance: 100 }]));
        const svc = new proximity_service_ts_1.IncidentRGIReindexService(db);
        await svc.rebuildRGIForIncident('i1');
    });
});
