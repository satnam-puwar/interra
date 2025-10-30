import { UUID } from '@intterra/shared-domain/value-objects';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReverseGeofenceService } from './reverse-geofence.service';
import type { IReverseGeofenceIndexRepository } from '@domain/interfaces';

describe('ReverseGeofenceService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('finds active incidents for user', async () => {
    const getActiveIncidentsForUser = vi.fn(async (_userId: UUID) =>
      Promise.resolve([
        {
          incidentId: new UUID('00000000-0000-4000-8000-000000000002'),
          distanceMeters: 10,
          loiId: new UUID('00000000-0000-4000-8000-000000000003'),
        },
      ]),
    );
    const mockRgiRepo = {
      getActiveIncidentsForUser,
      getIncidentsForLoi: vi.fn(),
      deleteByIncidentId: vi.fn(),
    } as unknown as IReverseGeofenceIndexRepository;

    const svc = new ReverseGeofenceService(mockRgiRepo);
    const userId = new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    const res = await svc.findActiveIncidentsForUser(userId);
    expect(res).toEqual([
      {
        incidentId: new UUID('00000000-0000-4000-8000-000000000002'),
        distanceMeters: 10,
        loiId: new UUID('00000000-0000-4000-8000-000000000003'),
      },
    ]);
    expect(getActiveIncidentsForUser).toHaveBeenCalledWith(userId);
  });

  it('finds incidents for LOI', async () => {
    const getIncidentsForLoi = vi.fn(async (_loiId: UUID, _userId: UUID) =>
      Promise.resolve([
        { incidentId: new UUID('00000000-0000-4000-8000-000000000004'), distanceMeters: 10 },
      ]),
    );
    const mockRgiRepo = {
      getActiveIncidentsForUser: vi.fn(),
      getIncidentsForLoi,
      deleteByIncidentId: vi.fn(async () => Promise.resolve()),
    } as unknown as IReverseGeofenceIndexRepository;

    const svc = new ReverseGeofenceService(mockRgiRepo);
    const loiId = new UUID('00000000-0000-4000-8000-000000000005');
    const userId = new UUID('00000000-0000-4000-8000-000000000006');
    const res = await svc.findIncidentsForLoi(loiId, userId);
    expect(res).toEqual([
      { incidentId: new UUID('00000000-0000-4000-8000-000000000004'), distanceMeters: 10 },
    ]);
    expect(getIncidentsForLoi).toHaveBeenCalledWith(loiId, userId);
  });
});
