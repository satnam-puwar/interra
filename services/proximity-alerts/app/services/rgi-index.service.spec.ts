import { UUID } from '@intterra/shared-domain/value-objects';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RGIIndexService } from './rgi-index.service';

describe('RGIIndexService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('computes and inserts entries inside tx', async () => {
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
});
