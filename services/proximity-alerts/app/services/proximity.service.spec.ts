import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  IncidentPerimeterService,
  ReverseGeofenceService,
  RGIIndexService,
  IncidentRGIReindexService,
} from './proximity.service.ts';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('Proximity services', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('IncidentPerimeterService returns mapped incidents with rounded distance', async () => {
    const mockIncidentRepo = {
      findActiveWithinPerimeter: vi.fn(async () =>
        Promise.resolve([
          {
            incidentId: '11111111-1111-4111-8111-111111111111',
            distance: 123.6,
            incidentCreationTimestamp: new Date(),
          },
        ]),
      ),
    } as any;
    const svc = new IncidentPerimeterService(mockIncidentRepo);
    const res = await svc.findIncidentsWithinPerimeter(1, 2, 100);
    expect(res).toEqual([
      { incidentId: new UUID('11111111-1111-4111-8111-111111111111'), distanceMeters: 124 },
    ]);
  });

  it('ReverseGeofenceService finds active incidents for user', async () => {
    const mockRgiRepo = {
      getActiveIncidentsForUser: vi.fn(async () =>
        Promise.resolve([
          {
            incidentId: new UUID('00000000-0000-4000-8000-000000000002'),
            distanceMeters: 10,
            loiId: new UUID('00000000-0000-4000-8000-000000000003'),
          },
        ]),
      ),
    } as any;
    const svc = new ReverseGeofenceService(mockRgiRepo);
    const res = await svc.findActiveIncidentsForUser(
      new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
    );
    expect(res).toEqual([
      {
        incidentId: new UUID('00000000-0000-4000-8000-000000000002'),
        distanceMeters: 10,
        loiId: new UUID('00000000-0000-4000-8000-000000000003'),
      },
    ]);
  });

  it('ReverseGeofenceService finds incidents for LOI', async () => {
    const mockRgiRepo = {
      getIncidentsForLoi: vi.fn(async () =>
        Promise.resolve([
          { incidentId: new UUID('00000000-0000-4000-8000-000000000004'), distanceMeters: 10 },
        ]),
      ),
      deleteByIncidentId: vi.fn(async () => Promise.resolve()),
    } as any;
    const svc = new ReverseGeofenceService(mockRgiRepo);
    const res = await svc.findIncidentsForLoi(
      new UUID('00000000-0000-4000-8000-000000000005'),
      new UUID('00000000-0000-4000-8000-000000000006'),
    );
    expect(res).toEqual([
      { incidentId: new UUID('00000000-0000-4000-8000-000000000004'), distanceMeters: 10 },
    ]);
  });

  it('RGIIndexService computes and inserts entries inside tx', async () => {
    const mockIncidentRepo = {
      findActiveWithinPerimeter: vi.fn(async () =>
        Promise.resolve([
          {
            incidentId: '00000000-0000-4000-8000-000000000007',
            incidentCreationTimestamp: new Date(),
            distance: 50,
          },
        ]),
      ),
    } as any;
    const mockRgiRepo = {
      replaceForLoiUser: vi.fn(async () => Promise.resolve()),
    } as any;
    const svc = new RGIIndexService(mockIncidentRepo, mockRgiRepo);
    await svc.computeIncidentsForLoi(
      new UUID('00000000-0000-4000-8000-000000000008'),
      new UUID('00000000-0000-4000-8000-000000000009'),
      1,
      2,
      100,
    );
    expect(mockIncidentRepo.findActiveWithinPerimeter).toHaveBeenCalled();
    expect(mockRgiRepo.replaceForLoiUser).toHaveBeenCalled();
  });

  it('IncidentRGIReindexService rebuilds for incident', async () => {
    const ts = new Date('2024-01-01T00:00:00.000Z');
    const mockIncidentRepo = {
      getById: vi.fn(async () =>
        Promise.resolve({
          incidentId: new UUID('00000000-0000-4000-8000-00000000000a'),
          location: 'POINT(0 0)',
          incidentCreationTimestamp: ts,
          radiusMeters: 100,
        }),
      ),
    } as any;
    const mockLoiRepo = {
      findEnabledWithinDistanceOfPoint: vi.fn(async () =>
        Promise.resolve([
          {
            loiId: new UUID('00000000-0000-4000-8000-00000000000b'),
            userId: new UUID('00000000-0000-4000-8000-00000000000c'),
            radiusMeters: 200,
            distance: 100,
          },
        ]),
      ),
    } as any;
    const mockRgiRepo = {
      create: vi.fn(async () => Promise.resolve()),
      deleteByIncidentId: vi.fn(async () => Promise.resolve()),
    } as any;
    const svc = new IncidentRGIReindexService(mockIncidentRepo, mockLoiRepo, mockRgiRepo);
    await svc.rebuildRGIForIncident(new UUID('00000000-0000-4000-8000-00000000000d'));
    expect(mockRgiRepo.create).toHaveBeenCalled();
    expect(mockRgiRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ incidentCreationTimestamp: ts }),
    );
  });
});
