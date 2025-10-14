import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  IncidentPerimeterService,
  ReverseGeofenceService,
  RGIIndexService,
  IncidentRGIReindexService,
} from '../app/services/proximity.service.ts';

const trx = {
  deleteFrom: vi.fn().mockReturnThis(),
  where: vi.fn().mockReturnThis(),
  execute: vi.fn(async () => Promise.resolve()),
  insertInto: vi.fn().mockReturnThis(),
  values: vi.fn().mockReturnThis(),
};

function makeDb(): any {
  return {
    selectFrom: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    selectAll: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    execute: vi.fn(async () => Promise.resolve([])),
    executeTakeFirst: vi.fn(async () => Promise.resolve(undefined)),
    transaction: vi.fn().mockReturnValue({
      execute: vi.fn(async (cb: (trx: any) => unknown) => Promise.resolve(cb(trx))),
    }),
    deleteFrom: vi.fn().mockReturnThis(),
    insertInto: vi.fn().mockReturnThis(),
    values: vi.fn().mockReturnThis(),
  } as any;
}

describe('Proximity services', () => {
  let db: any;

  beforeEach(() => {
    vi.clearAllMocks();
    db = makeDb();
  });

  it('IncidentPerimeterService returns mapped incidents with rounded distance', async (): Promise<void> => {
    db.execute = vi.fn(async () => Promise.resolve([{ incidentId: 'i1', distance: 123.6 }]));
    const svc = new IncidentPerimeterService(db);
    const res = await svc.findIncidentsWithinPerimeter(1, 2, 100);
    expect(res).toEqual([{ incidentId: 'i1', distanceMeters: 124 }]);
  });

  it('ReverseGeofenceService finds active incidents for user', async (): Promise<void> => {
    db.execute = vi.fn(async () =>
      Promise.resolve([{ incidentId: 'i1', distanceMeters: 10, loiId: 'l1' }]),
    );
    const svc = new ReverseGeofenceService(db);
    const res = await svc.findActiveIncidentsForUser('u1');
    expect(res).toEqual([{ incidentId: 'i1', distanceMeters: 10, loiId: 'l1' }]);
  });

  it('ReverseGeofenceService finds incidents for LOI', async (): Promise<void> => {
    db.execute = vi.fn(async () => Promise.resolve([{ incidentId: 'i1', distanceMeters: 10 }]));
    const svc = new ReverseGeofenceService(db);
    const res = await svc.findIncidentsForLoi('l1', 'u1');
    expect(res).toEqual([{ incidentId: 'i1', distanceMeters: 10 }]);
  });

  it('RGIIndexService computes and inserts entries inside tx', async (): Promise<void> => {
    db.execute = vi.fn(async () =>
      Promise.resolve([{ incidentId: 'i1', incidentCreationTimestamp: new Date(), distance: 50 }]),
    );
    const svc = new RGIIndexService(db);
    await svc.computeIncidentsForLoi('l1', 'u1', 1, 2, 100);
    expect(trx.deleteFrom).toHaveBeenCalledWith('proximity.reverse_geofence_index');
    expect(trx.insertInto).toHaveBeenCalledWith('proximity.reverse_geofence_index');
  });

  it('IncidentRGIReindexService rebuilds for incident', async (): Promise<void> => {
    db.executeTakeFirst = vi.fn(async () =>
      Promise.resolve({
        incidentId: 'i1',
        location: 'POINT(0 0)',
        incidentCreationTimestamp: new Date(),
        radiusMeters: 100,
      }),
    );
    db.execute = vi.fn(async () =>
      Promise.resolve([{ loiId: 'l1', userId: 'u1', radiusMeters: 200, distance: 100 }]),
    );
    const svc = new IncidentRGIReindexService(db);
    await svc.rebuildRGIForIncident('i1');
  });
});
