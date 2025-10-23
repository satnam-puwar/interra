import { UUID } from '@intterra/shared-domain/value-objects';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IncidentPerimeterService } from './incident-perimeter.service';

describe('IncidentPerimeterService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns mapped incidents with rounded distance', async () => {
    const mockIncidentRepo = {
      findActiveWithinPerimeter: vi.fn(async () =>
        Promise.resolve([
          {
            incidentId: new UUID('11111111-1111-4111-8111-111111111111'),
            distanceMeters: 123.6,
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
});
