import { UUID } from '@intterra/shared-domain/value-objects';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReverseGeofenceService } from './reverse-geofence.service';

describe('ReverseGeofenceService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('finds active incidents for user', async () => {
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

  it('finds incidents for LOI', async () => {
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
});
