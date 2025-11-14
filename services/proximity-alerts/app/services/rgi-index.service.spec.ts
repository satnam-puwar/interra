import { UUID } from '@intterra/shared-domain/value-objects';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RGIIndexService } from './rgi-index.service';
import type { IIncidentRepository, IReverseGeofenceIndexRepository } from '@domain/repositories';

// Type definitions for mock repositories
interface MockIncidentRepository extends IIncidentRepository {
  findActiveWithinPerimeter(): Promise<
    Array<{
      incidentId: UUID;
      incidentCreationTimestamp: Date;
      distanceMeters: number;
    }>
  >;
}

interface MockReverseGeofenceIndexRepository extends IReverseGeofenceIndexRepository {
  replaceForLoiUser(): Promise<void>;
}

describe('RGIIndexService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('computes and inserts entries inside tx', async () => {
    const mockIncidentRepo: MockIncidentRepository = {
      findActiveWithinPerimeter: vi.fn(async () =>
        Promise.resolve([
          {
            incidentId: new UUID('00000000-0000-4000-8000-000000000007'),
            incidentCreationTimestamp: new Date(),
            distanceMeters: 50,
          },
        ]),
      ),
      // Add all required methods from IIncidentRepository
      create: vi.fn(),
      getById: vi.fn(),
      getByTenantId: vi.fn(),
      getActiveByTenantId: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      findRecentActiveWithinPerimeter: vi.fn(),
    };
    const mockRgiRepo: MockReverseGeofenceIndexRepository = {
      replaceForLoiUser: vi.fn(async () => Promise.resolve()),
      // Add all required methods from IReverseGeofenceIndexRepository
      create: vi.fn(),
      getByUserId: vi.fn(),
      getByIncidentId: vi.fn(),
      getByLoiId: vi.fn(),
      deleteByIncidentId: vi.fn(),
      deleteByLoiId: vi.fn(),
      deleteByUserId: vi.fn(),
      deleteByLoiAndUser: vi.fn(),
      getActiveIncidentsForUser: vi.fn(),
      getIncidentsForLoi: vi.fn(),
      replaceForIncident: vi.fn(),
    };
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

  it('filters out incidents beyond radius before replacing', async () => {
    const mockIncidentRepo: any = {
      findActiveWithinPerimeter: vi.fn(async () =>
        Promise.resolve([
          {
            incidentId: new UUID('00000000-0000-4000-8000-000000000010'),
            incidentCreationTimestamp: new Date(),
            distanceMeters: 50,
          },
          {
            incidentId: new UUID('00000000-0000-4000-8000-000000000011'),
            incidentCreationTimestamp: new Date(),
            distanceMeters: 150,
          },
        ]),
      ),
      create: vi.fn(),
      getById: vi.fn(),
      getByTenantId: vi.fn(),
      getActiveByTenantId: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      findRecentActiveWithinPerimeter: vi.fn(),
    };
    const mockRgiRepo: any = { replaceForLoiUser: vi.fn(async () => Promise.resolve(undefined)) };
    const svc = new RGIIndexService(mockIncidentRepo, mockRgiRepo);
    const loi = new UUID('00000000-0000-4000-8000-000000000012');
    const user = new UUID('00000000-0000-4000-8000-000000000013');
    await svc.computeIncidentsForLoi(loi, user, 1, 2, 100);
    expect(mockRgiRepo.replaceForLoiUser).toHaveBeenCalledTimes(1);
    const [[, , entries]] = mockRgiRepo.replaceForLoiUser.mock.calls;
    expect(entries).toHaveLength(1);
    const [firstEntry] = entries;
    expect(firstEntry.incidentId.attributes.value).toBe('00000000-0000-4000-8000-000000000010');
  });
});
