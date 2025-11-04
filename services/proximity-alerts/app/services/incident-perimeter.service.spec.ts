import { UUID } from '@intterra/shared-domain/value-objects';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IncidentPerimeterService } from './incident-perimeter.service';

// Type definition for mock incident repository
interface MockIncidentRepository {
  findActiveWithinPerimeter(): Promise<
    Array<{
      incidentId: UUID;
      distanceMeters: number;
      incidentCreationTimestamp: Date;
    }>
  >;
}

describe('IncidentPerimeterService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns mapped incidents with rounded distance', async () => {
    const mockIncidentRepo: MockIncidentRepository = {
      findActiveWithinPerimeter: vi.fn(async () =>
        Promise.resolve([
          {
            incidentId: new UUID('11111111-1111-4111-8111-111111111111'),
            distanceMeters: 123.6,
            incidentCreationTimestamp: new Date(),
          },
        ]),
      ),
    };
    const svc = new IncidentPerimeterService(mockIncidentRepo as unknown as any);
    const res = await svc.findIncidentsWithinPerimeter(1, 2, 100);
    expect(res).toEqual([
      { incidentId: new UUID('11111111-1111-4111-8111-111111111111'), distanceMeters: 124 },
    ]);
  });
});
