import { UUID } from '@intterra/shared-domain/value-objects';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IncidentRGIReindexService } from './incident-rgi-reindex.service';

describe('IncidentRGIReindexService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rebuilds for incident', async () => {
    const ts = new Date('2024-01-01T00:00:00.000Z');
    const mockIncidentRepo = {
      getById: vi.fn(async () =>
        Promise.resolve({
          incidentId: new UUID('00000000-0000-4000-8000-00000000000a'),
          location: 'POINT(0 0)',
          incidentCreationTimestamp: ts,
          createdAt: ts,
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
      replaceForIncident: vi.fn(async () => Promise.resolve()),
    } as any;
    const svc = new IncidentRGIReindexService(mockIncidentRepo, mockLoiRepo, mockRgiRepo);
    await svc.rebuildRGIForIncident(new UUID('00000000-0000-4000-8000-00000000000d'));
    expect(mockRgiRepo.replaceForIncident).toHaveBeenCalled();
    expect(mockRgiRepo.replaceForIncident).toHaveBeenCalledWith(
      new UUID('00000000-0000-4000-8000-00000000000a'),
      [
        expect.objectContaining({
          loiId: new UUID('00000000-0000-4000-8000-00000000000b'),
          userId: new UUID('00000000-0000-4000-8000-00000000000c'),
          distanceMeters: 100,
          incidentCreationTimestamp: ts,
        }),
      ],
    );
  });
});
