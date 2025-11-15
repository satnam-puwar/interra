import { UUID } from '@intterra/shared-domain/value-objects';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReverseGeofenceService } from './reverse-geofence.service';
import type { IReverseGeofenceIndexRepository } from '@domain/repositories';

const buildRepoMock = (overrides: Partial<IReverseGeofenceIndexRepository>): IReverseGeofenceIndexRepository =>
  ({
    create: vi.fn(),
    getByUserId: vi.fn(),
    getByIncidentId: vi.fn(),
    getByLoiId: vi.fn(),
    deleteByIncidentId: vi.fn(async () => Promise.resolve(0)),
    deleteByLoiId: vi.fn(async () => Promise.resolve(0)),
    deleteByUserId: vi.fn(async () => Promise.resolve(0)),
    deleteByLoiAndUser: vi.fn(async () => Promise.resolve(0)),
    getActiveIncidentsForUser: vi.fn(),
    getIncidentsForLoi: vi.fn(),
    replaceForLoiUser: vi.fn(async () => Promise.resolve()),
    replaceForIncident: vi.fn(async () => Promise.resolve()),
    ...overrides,
  }) satisfies IReverseGeofenceIndexRepository;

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
    const mockRgiRepo = buildRepoMock({ getActiveIncidentsForUser });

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
      Promise.resolve([{ incidentId: new UUID('00000000-0000-4000-8000-000000000004'), distanceMeters: 10 }]),
    );
    const mockRgiRepo = buildRepoMock({ getIncidentsForLoi });

    const svc = new ReverseGeofenceService(mockRgiRepo);
    const loiId = new UUID('00000000-0000-4000-8000-000000000005');
    const userId = new UUID('00000000-0000-4000-8000-000000000006');
    const res = await svc.findIncidentsForLoi(loiId, userId);
    expect(res).toEqual([{ incidentId: new UUID('00000000-0000-4000-8000-000000000004'), distanceMeters: 10 }]);
    expect(getIncidentsForLoi).toHaveBeenCalledWith(loiId, userId);
  });
});
