import { UUID } from '@intterra/shared-domain/value-objects';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IncidentPerimeterService } from './incident-perimeter.service';
import type { IIncidentRepository } from '@domain/interfaces';

// Using the real repository interface to avoid unsafe casts

describe('IncidentPerimeterService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns mapped incidents with rounded distance', async () => {
    const mockIncidentRepo: IIncidentRepository = {
      // Unused methods for this spec can be no-op or simple stubs
      create: vi.fn(),
      getById: vi.fn(),
      getByTenantId: vi.fn(),
      getActiveByTenantId: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      findActiveWithinPerimeter: vi.fn(async (point: string, radiusMeters: number) => {
        // Validate that service passes correct parameters (lon first in POINT, then lat)
        expect(point).toBe('POINT(2 1)');
        expect(radiusMeters).toBe(100);
        return Promise.resolve([
          {
            incidentId: new UUID('11111111-1111-4111-8111-111111111111'),
            distanceMeters: 123.6,
            incidentCreationTimestamp: new Date(),
          },
        ]);
      }),
      findRecentActiveWithinPerimeter: vi.fn(
        async (_point: string, _radius: number, _since: Date) => {
          return Promise.resolve([]);
        },
      ),
    };
    const svc = new IncidentPerimeterService(mockIncidentRepo);
    const res = await svc.findIncidentsWithinPerimeter(1, 2, 100);
    expect(res).toEqual([
      { incidentId: new UUID('11111111-1111-4111-8111-111111111111'), distanceMeters: 124 },
    ]);
  });

  it('returns mapped recent incidents with rounded distance and passes since', async () => {
    const since = new Date('2024-01-01T00:00:00.000Z');
    const mockIncidentRepo: IIncidentRepository = {
      create: vi.fn(),
      getById: vi.fn(),
      getByTenantId: vi.fn(),
      getActiveByTenantId: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      findActiveWithinPerimeter: vi.fn(),
      findRecentActiveWithinPerimeter: vi.fn((point: string, radius: number, s: Date) => {
        expect(point).toBe('POINT(2 1)');
        expect(radius).toBe(100);
        expect(s).toBe(since);
        return [
          {
            incidentId: new UUID('22222222-2222-4222-8222-222222222222'),
            distanceMeters: 199.4,
            incidentCreationTimestamp: new Date(),
          },
        ];
      }),
    } as unknown as IIncidentRepository;

    const svc = new IncidentPerimeterService(mockIncidentRepo);
    const res = await svc.findRecentIncidentsWithinPerimeter(1, 2, 100, since);
    expect(res).toEqual([
      { incidentId: new UUID('22222222-2222-4222-8222-222222222222'), distanceMeters: 199 },
    ]);
  });
});
