import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocationProcessorService } from '../app/services/location-processor.service.ts';
import { UUID } from '@intterra/shared-domain/value-objects';
import * as validators from '../domain/events/validators.ts';

vi.mock('@azure/event-hubs', () => ({
  EventHubConsumerClient: class {
    constructor(
      public group: string,
      public cs: string,
      public name: string,
    ) {}
    subscribe = vi.fn(() => ({
      close: vi.fn(async () => {
        await Promise.resolve();
      }),
    }));
    close = vi.fn(async () => {
      await Promise.resolve();
    });
    getEventHubProperties = vi.fn(async () => {
      await Promise.resolve();
      return { name: 'locations-eh' };
    });
  },
}));

describe('LocationProcessorService', () => {
  const config = {
    connectionString: 'Endpoint=sb://test/;SharedAccessKeyName=x;SharedAccessKey=y;',
    eventHubName: 'locations-eh',
    consumerGroup: '$Default',
    maxBatchSize: 50,
    maxWaitTimeInSeconds: 5,
    catchupMinDistanceMeters: 100, // example value, adjust as needed
    catchupMinIntervalMs: 60000, // example value, adjust as needed
    userLocationsGeohashPrecision: 5, // example value, adjust as needed
  };

  const container = {
    redisService: {
      hGetAll: vi.fn(async () => Promise.resolve({})),
      geoAdd: vi.fn(async () => Promise.resolve(1)),
      hSet: vi.fn(async () => Promise.resolve(1)),
      client: { expire: vi.fn(async () => Promise.resolve(1)) },
    },
    cosmosService: { shouldEnqueue: vi.fn(async () => Promise.resolve(true)) },
    perimeterStateService: {
      checkPerimeterTransition: vi.fn(async () => Promise.resolve([])),
    },
    incidentPerimeterService: {
      findIncidentsWithinPerimeter: vi.fn(async () =>
        Promise.resolve([
          { incidentId: new UUID('22222222-2222-4222-8222-222222222222'), distanceMeters: 100 },
        ]),
      ),
      findRecentIncidentsWithinPerimeter: vi.fn(async () => Promise.resolve([])),
    },
    reverseGeofenceService: {
      findActiveIncidentsForUser: vi.fn(async () =>
        Promise.resolve([{ loiId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') }]),
      ),
    },
    rgiIndexService: { computeIncidentsForLoi: vi.fn(async () => Promise.resolve()) },
    incidentRepository: {
      getById: vi.fn(async () =>
        Promise.resolve({
          radiusMeters: 1000,
          incidentId: new UUID('22222222-2222-4222-8222-222222222222'),
        }),
      ),
    },
    notificationQueueService: {
      enqueueTransitions: vi.fn(async () => Promise.resolve({ attempted: 1, enqueued: 1 })),
    },
  } as any;

  let svc: LocationProcessorService;

  beforeEach(() => {
    vi.clearAllMocks();
    svc = new LocationProcessorService(config, container);
  });

  it('start and stop subscribe/close', async () => {
    await svc.start();
    await svc.stop();
  });

  it('healthCheck proxies to consumer', async () => {
    await expect(svc.healthCheck()).resolves.toBeUndefined();
  });

  it('processes valid events and updates services', async () => {
    const events = [
      { body: { userId: '00000000-0000-0000-0000-000000000000', lat: 1, lon: 2, proximityKm: 1 } },
    ];
    // @ts-ignore accessing private for unit test
    await (svc as any).processLocationEvents(events, { partitionId: '0' });
    expect(container.incidentPerimeterService.findIncidentsWithinPerimeter).toHaveBeenCalled();
    expect(container.redisService.geoAdd).toHaveBeenCalled();
    expect(container.rgiIndexService.computeIncidentsForLoi).toHaveBeenCalled();
  });

  it('returns early when no events in batch', async () => {
    // @ts-ignore accessing private for unit test
    await expect(
      (svc as any).processLocationEvents([], { partitionId: '0' }),
    ).resolves.toBeUndefined();
  });

  it('skips invalid events', async () => {
    const spy = vi
      .spyOn(validators, 'validateLocationEvent')
      .mockReturnValue({ isValid: false, errors: ['bad'] } as any);
    // @ts-ignore accessing private for unit test
    await expect(
      (svc as any).processLocationEvents([{ body: {} }], { partitionId: '0' }),
    ).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('still computes RGI and writes to redis when shouldEnqueue=false (only notifications are gated)', async () => {
    container.cosmosService.shouldEnqueue = vi.fn(async () => Promise.resolve(false));
    // @ts-ignore accessing private for unit test
    await (svc as any).processLocationEvents(
      [{ body: { userId: 'u1', lat: 1, lon: 2, proximityKm: 1 } }],
      { partitionId: '0' },
    );
    expect(container.rgiIndexService.computeIncidentsForLoi).toHaveBeenCalled();
    expect(container.redisService.geoAdd).toHaveBeenCalled();
  });

  it('does not compute RGI when reverse geofence returns empty', async () => {
    container.reverseGeofenceService.findActiveIncidentsForUser = vi.fn(async () =>
      Promise.resolve([]),
    );
    // @ts-ignore accessing private for unit test
    await (svc as any).processLocationEvents(
      [{ body: { userId: 'u1', lat: 1, lon: 2, proximityKm: 1 } }],
      { partitionId: '0' },
    );
    expect(container.rgiIndexService.computeIncidentsForLoi).not.toHaveBeenCalled();
  });

  it('skips catch-up query when movement and interval are below thresholds', async () => {
    // Simulate a recent last location very close by and very recent timestamp
    const now = Date.now();
    container.redisService.hGetAll = vi.fn(async () =>
      Promise.resolve({ lat: '1.000001', lon: '2.000001', timestamp: String(now - 1000) }),
    );
    const spyRecent = vi.spyOn(
      container.incidentPerimeterService,
      'findRecentIncidentsWithinPerimeter',
    );
    // @ts-ignore accessing private for unit test
    await (svc as any).processLocationEvents(
      [{ body: { userId: 'u1', lat: 1, lon: 2, proximityKm: 1 } }],
      { partitionId: '0' },
    );
    expect(spyRecent).not.toHaveBeenCalled();
    // We still execute the normal perimeter lookup
    expect(container.incidentPerimeterService.findIncidentsWithinPerimeter).toHaveBeenCalled();
  });

  it('continues processing when an incident lookup returns null (logged and skipped)', async () => {
    // Force repository to return undefined to trigger the error path inside processLocationEvent
    container.incidentRepository.getById = vi.fn(async () => undefined);
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    // @ts-ignore accessing private for unit test
    await expect(
      (svc as any).processLocationEvents(
        [{ body: { userId: 'u1', lat: 1, lon: 2, proximityKm: 1 } }],
        { partitionId: '0' },
      ),
    ).resolves.toBeUndefined();
    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
  });

  it('throws when start called twice', async () => {
    await svc.start();
    await expect(svc.start()).rejects.toThrow('already running');
    await svc.stop();
  });

  it('healthCheck throws when consumer fails', async () => {
    // @ts-ignore reach into private consumer for test
    (svc as any).consumerClient.getEventHubProperties = vi.fn(async () =>
      Promise.reject(new Error('down')),
    );
    await expect(svc.healthCheck()).rejects.toThrow('health check failed');
  });
});
