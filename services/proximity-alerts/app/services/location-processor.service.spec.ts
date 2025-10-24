import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocationProcessorService } from './location-processor.service';
import { UUID } from '@intterra/shared-domain/value-objects';
import * as validators from '@domain/events/validators';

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
    catchupMinDistanceMeters: 100,
    catchupMinIntervalMs: 60000,
    userLocationsGeohashPrecision: 5,
  };

  const container = {
    redisService: {
      hGetAll: vi.fn(async () => {
        await Promise.resolve();
        return {} as Record<string, string>;
      }),
      geoAdd: vi.fn(async () => {
        await Promise.resolve();
        return 1;
      }),
      hSet: vi.fn(async () => {
        await Promise.resolve();
        return 1;
      }),
      client: {
        expire: vi.fn(async () => {
          await Promise.resolve();
          return 1;
        }),
      },
    },
    cosmosService: {
      shouldEnqueue: vi.fn(async () => {
        await Promise.resolve();
        return true;
      }),
      enqueueNotification: vi.fn(async () => {
        await Promise.resolve();
        return undefined;
      }),
    },
    perimeterStateService: {
      checkPerimeterTransition: vi.fn(async () => {
        await Promise.resolve();
        return [] as unknown[];
      }),
    },
    incidentPerimeterService: {
      findIncidentsWithinPerimeter: vi.fn(async () => {
        await Promise.resolve();
        return [
          { incidentId: new UUID('22222222-2222-4222-8222-222222222222'), distanceMeters: 100 },
        ];
      }),
      findRecentIncidentsWithinPerimeter: vi.fn(async () => {
        await Promise.resolve();
        return [] as unknown[];
      }),
    },
    reverseGeofenceService: {
      findActiveIncidentsForUser: vi.fn(async () => {
        await Promise.resolve();
        return [{ loiId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') }];
      }),
    },
    rgiIndexService: {
      computeIncidentsForLoi: vi.fn(async () => {
        await Promise.resolve();
      }),
    },
    incidentRepository: {
      getById: vi.fn(async () => {
        await Promise.resolve();
        return {
          radiusMeters: 1000,
          incidentId: new UUID('22222222-2222-4222-8222-222222222222'),
        };
      }),
    },
    notificationQueueService: {
      enqueueTransitions: vi.fn(async () => {
        await Promise.resolve();
        return { attempted: 1, enqueued: 1 };
      }),
    },
    loiUpdateProcessorService: {
      processLoiUpdate: vi.fn(async () => {
        await Promise.resolve();
      }),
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
      { userId: '00000000-0000-0000-0000-000000000000', lat: 1, lon: 2, proximityKm: 1 },
    ];
    // @ts-ignore accessing private for unit test
    await (svc as any).processLocationEvents(events, { sourcePartitionId: '0' });
    expect(container.incidentPerimeterService.findIncidentsWithinPerimeter).toHaveBeenCalled();
    expect(container.redisService.geoAdd).toHaveBeenCalled();
    expect(container.rgiIndexService.computeIncidentsForLoi).toHaveBeenCalled();
  });

  it('returns early when no events in batch', async () => {
    // @ts-ignore accessing private for unit test
    await expect(
      (svc as any).processLocationEvents([], { sourcePartitionId: '0' }),
    ).resolves.toBeUndefined();
  });

  it('skips invalid events', async () => {
    const spy = vi
      .spyOn(validators, 'validateLocationEvent')
      .mockReturnValue({ isValid: false, errors: ['bad'] } as any);
    // @ts-ignore accessing private for unit test
    await expect(
      (svc as any).processLocationEvents([{}], { sourcePartitionId: '0' }),
    ).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('still computes RGI and writes to redis when shouldEnqueue=false (only notifications are gated)', async () => {
    container.cosmosService.shouldEnqueue = vi.fn(async () => {
      await Promise.resolve();
      return false;
    });
    // @ts-ignore accessing private for unit test
    await (svc as any).processLocationEvents(
      [
        {
          userId: '11111111-1111-4111-8111-111111111111',
          lat: 1,
          lon: 2,
          proximityKm: 1,
        },
      ],
      { sourcePartitionId: '0' },
    );
    expect(container.rgiIndexService.computeIncidentsForLoi).toHaveBeenCalled();
    expect(container.redisService.geoAdd).toHaveBeenCalled();
  });

  it('does not compute RGI when reverse geofence returns empty', async () => {
    container.reverseGeofenceService.findActiveIncidentsForUser = vi.fn(async () => {
      await Promise.resolve();
      return [] as unknown[];
    });
    // @ts-ignore accessing private for unit test
    await (svc as any).processLocationEvents(
      [
        {
          userId: '11111111-1111-4111-8111-111111111111',
          lat: 1,
          lon: 2,
          proximityKm: 1,
        },
      ],
      { sourcePartitionId: '0' },
    );
    expect(container.rgiIndexService.computeIncidentsForLoi).not.toHaveBeenCalled();
  });

  it('skips catch-up query when movement and interval are below thresholds', async () => {
    // Simulate a recent last location very close by and very recent timestamp
    const now = Date.now();
    container.redisService.hGetAll = vi.fn(async () => {
      await Promise.resolve();
      return {
        lat: '1.000001',
        lon: '2.000001',
        timestamp: String(now - 1000),
      } as Record<string, string>;
    });
    const spyRecent = vi.spyOn(
      container.incidentPerimeterService,
      'findRecentIncidentsWithinPerimeter',
    );
    // @ts-ignore accessing private for unit test
    await (svc as any).processLocationEvents(
      [
        {
          userId: '11111111-1111-4111-8111-111111111111',
          lat: 1,
          lon: 2,
          proximityKm: 1,
        },
      ],
      { sourcePartitionId: '0' },
    );
    expect(spyRecent).not.toHaveBeenCalled();
    // We still execute the normal perimeter lookup
    expect(container.incidentPerimeterService.findIncidentsWithinPerimeter).toHaveBeenCalled();
  });

  it('continues processing when an incident lookup returns null (logged and skipped)', async () => {
    // Force repository to return undefined to trigger the error path inside processLocationEvent
    container.incidentRepository.getById = vi.fn(async () => {
      await Promise.resolve();
      return undefined;
    });
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    // @ts-ignore accessing private for unit test
    await expect(
      (svc as any).processLocationEvents(
        [
          {
            userId: '11111111-1111-4111-8111-111111111111',
            lat: 1,
            lon: 2,
            proximityKm: 1,
          },
        ],
        { sourcePartitionId: '0' },
      ),
    ).resolves.toBeUndefined();
    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
  });

  it('does not compute RGI when reverse geofence returns empty', async () => {
    container.reverseGeofenceService.findActiveIncidentsForUser = vi.fn(async () => {
      await Promise.resolve();
      return [] as unknown[];
    });
    // @ts-ignore accessing private for unit test
    await (svc as any).processLocationEvents([{ userId: 'u1', lat: 1, lon: 2, proximityKm: 1 }], {
      sourcePartitionId: '0',
    });
    expect(container.rgiIndexService.computeIncidentsForLoi).not.toHaveBeenCalled();
  });

  it('skips catch-up query when movement and interval are below thresholds', async () => {
    // Simulate a recent last location very close by and very recent timestamp
    const now = Date.now();
    container.redisService.hGetAll = vi.fn(async () => {
      await Promise.resolve();
      return {
        lat: '1.000001',
        lon: '2.000001',
        timestamp: String(now - 1000),
      } as Record<string, string>;
    });
    const spyRecent = vi.spyOn(
      container.incidentPerimeterService,
      'findRecentIncidentsWithinPerimeter',
    );
    // @ts-ignore accessing private for unit test
    await (svc as any).processLocationEvents([{ userId: 'u1', lat: 1, lon: 2, proximityKm: 1 }], {
      sourcePartitionId: '0',
    });
    expect(spyRecent).not.toHaveBeenCalled();
    // We still execute the normal perimeter lookup
    expect(container.incidentPerimeterService.findIncidentsWithinPerimeter).toHaveBeenCalled();
  });

  it('continues processing when an incident lookup returns null (logged and skipped)', async () => {
    // Force repository to return undefined to trigger the error path inside processLocationEvent
    container.incidentRepository.getById = vi.fn(async () => {
      await Promise.resolve();
      return undefined;
    });
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    // @ts-ignore accessing private for unit test
    await expect(
      (svc as any).processLocationEvents([{ userId: 'u1', lat: 1, lon: 2, proximityKm: 1 }], {
        sourcePartitionId: '0',
      }),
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

  it('executes catch-up path and enqueues notifications based on transitions', async () => {
    // No previous state -> force catch-up branch
    container.redisService.hGetAll = vi.fn(async () => {
      await Promise.resolve();
      return {} as Record<string, string>;
    });
    // Return a recent incident from catch-up query
    container.incidentPerimeterService.findRecentIncidentsWithinPerimeter = vi.fn(async () => {
      await Promise.resolve();
      return [
        { incidentId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'), distanceMeters: 50 },
        { incidentId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2'), distanceMeters: 80 },
      ];
    });
    // Incident repo resolves both
    container.incidentRepository.getById = vi.fn(async () => {
      await Promise.resolve();
      return {
        radiusMeters: 500,
        incidentId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'),
      };
    });
    // Transitions: one notify, one no-op
    container.perimeterStateService.checkPerimeterTransition = vi.fn(async () => {
      await Promise.resolve();
      return [
        {
          shouldNotify: true,
          notificationType: 'ENTER',
          incidentId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
        },
        { shouldNotify: false, incidentId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2' },
      ];
    });
    container.cosmosService.shouldEnqueue = vi.fn(async () => {
      await Promise.resolve();
      return true;
    });
    container.cosmosService.enqueueNotification = vi.fn(async () => {
      await Promise.resolve();
      return undefined;
    });

    // @ts-ignore private access for test
    await (svc as any).processLocationEvents(
      [{ userId: '00000000-0000-0000-0000-000000000000', lat: 1, lon: 2, proximityKm: 1 }],
      { sourcePartitionId: '0' },
    );

    expect(
      container.incidentPerimeterService.findRecentIncidentsWithinPerimeter,
    ).toHaveBeenCalled();
    expect(container.perimeterStateService.checkPerimeterTransition).toHaveBeenCalled();
    expect(container.cosmosService.shouldEnqueue).toHaveBeenCalledTimes(1);
    expect(container.cosmosService.enqueueNotification).toHaveBeenCalledTimes(1);
    // Catch-up state updated and TTL set
    expect(container.redisService.hSet).toHaveBeenCalledWith(
      expect.stringContaining('user:catchup:'),
      'lat',
      '1',
    );
    expect(container.redisService.client.expire).toHaveBeenCalled();
  });

  it('handles error during catch-up transition processing without failing batch', async () => {
    container.redisService.hGetAll = vi.fn(async () => Promise.resolve({}));
    container.incidentPerimeterService.findRecentIncidentsWithinPerimeter = vi.fn(async () => {
      await Promise.resolve();
      return [{ incidentId: new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), distanceMeters: 30 }];
    });
    container.incidentRepository.getById = vi.fn(async () =>
      Promise.resolve({
        radiusMeters: 500,
        incidentId: new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
      }),
    );
    container.perimeterStateService.checkPerimeterTransition = vi.fn(async () => {
      await Promise.resolve();
      return [
        {
          shouldNotify: true,
          notificationType: 'EXIT',
          incidentId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        },
      ];
    });
    container.cosmosService.shouldEnqueue = vi.fn(async () => {
      await Promise.resolve();
      return true;
    });
    container.cosmosService.enqueueNotification = vi.fn(async () => {
      await Promise.resolve();
      throw new Error('fail');
    });
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    // @ts-ignore private access for test
    await expect(
      (svc as any).processLocationEvents(
        [{ userId: '00000000-0000-0000-0000-000000000000', lat: 1, lon: 2, proximityKm: 1 }],
        { sourcePartitionId: '0' },
      ),
    ).resolves.toBeUndefined();

    expect(errSpy).toHaveBeenCalledWith(
      'Error processing catch-up incident for user',
      expect.objectContaining({ userId: '00000000-0000-0000-0000-000000000000' }),
    );
    errSpy.mockRestore();
  });

  it('returns early and skips downstream work when no incidents within proximity', async () => {
    container.incidentPerimeterService.findIncidentsWithinPerimeter = vi.fn(async () => {
      await Promise.resolve();
      return [] as unknown[];
    });
    // Reset calls
    container.redisService.geoAdd.mockClear();
    container.rgiIndexService.computeIncidentsForLoi.mockClear();
    container.redisService.hSet.mockClear();

    // @ts-ignore private access
    await (svc as any).processLocationEvents(
      [{ userId: '00000000-0000-0000-0000-000000000000', lat: 1, lon: 2, proximityKm: 1 }],
      { sourcePartitionId: '0' },
    );

    expect(container.redisService.geoAdd).not.toHaveBeenCalled();
    expect(container.rgiIndexService.computeIncidentsForLoi).not.toHaveBeenCalled();
    // Catch-up updates may have written to hSet, but location storage should not
    const hsetCalls: unknown[][] = container.redisService.hSet.mock.calls;
    expect(
      hsetCalls.some(call => typeof call[0] === 'string' && call[0].startsWith('user:location:')),
    ).toBe(false);
  });

  it('processes LOI events when enabled in location stream', async () => {
    // Create a new service instance with LOI enabled
    const svc2 = new LocationProcessorService(
      { ...config, enableLoiEventsInLocationStream: true },
      container,
    );
    // Make location validator invalid so LOI path is used
    const locSpy = vi
      .spyOn(validators, 'validateLocationEvent')
      .mockReturnValue({ isValid: false, errors: ['invalid'] } as any);
    const loiPayload = {
      loiId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      userId: '00000000-0000-0000-0000-000000000000',
      lat: 1,
      lon: 2,
      radiusMeters: 25,
      enabled: true,
    };
    const loiSpy = vi
      .spyOn(validators, 'validateLoiUpdateEvent')
      .mockReturnValue({ isValid: true, data: loiPayload } as any);

    // @ts-ignore private access
    await (svc2 as any).processLocationEvents([loiPayload], { sourcePartitionId: '0' });
    expect(container.loiUpdateProcessorService.processLoiUpdate).toHaveBeenCalledWith(loiPayload);

    locSpy.mockRestore();
    loiSpy.mockRestore();
  });
});
