import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocationProcessorCoreService } from './location-processor-core.service';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { LocationEvent } from '@domain/types/events';

// Type definitions for Location Processor mock interfaces
interface MockRedisService {
  getAllFields?: ReturnType<typeof vi.fn>;
  geoAdd?: ReturnType<typeof vi.fn>;
  setField?: ReturnType<typeof vi.fn>;
  getField?: ReturnType<typeof vi.fn>;
  deleteField?: ReturnType<typeof vi.fn>;
  incrementWithTtl?: ReturnType<typeof vi.fn>;
  expire?: ReturnType<typeof vi.fn>;
  connect?: ReturnType<typeof vi.fn>;
  close?: ReturnType<typeof vi.fn>;
  healthCheck?: ReturnType<typeof vi.fn>;
}

interface MockCosmosService {
  shouldEnqueue?: ReturnType<typeof vi.fn>;
  enqueueNotification: ReturnType<typeof vi.fn>;
  verifyInfrastructure?: ReturnType<typeof vi.fn>;
  close?: ReturnType<typeof vi.fn>;
}

interface MockPerimeterStateService {
  checkPerimeterTransition?: ReturnType<typeof vi.fn>;
  upsertState?: ReturnType<typeof vi.fn>;
  getState?: ReturnType<typeof vi.fn>;
  deleteState?: ReturnType<typeof vi.fn>;
  getActiveStatesForUser?: ReturnType<typeof vi.fn>;
  close?: ReturnType<typeof vi.fn>;
}

interface MockIncidentPerimeterService {
  findIncidentsWithinPerimeter?: ReturnType<typeof vi.fn>;
  findRecentIncidentsWithinPerimeter?: ReturnType<typeof vi.fn>;
  findActiveWithinPerimeter?: ReturnType<typeof vi.fn>;
  close?: ReturnType<typeof vi.fn>;
}

interface MockReverseGeofenceService {
  findActiveIncidentsForUser: ReturnType<typeof vi.fn>;
  close?: ReturnType<typeof vi.fn>;
}

interface MockRgiIndexService {
  computeIncidentsForLoi: ReturnType<typeof vi.fn>;
  close?: ReturnType<typeof vi.fn>;
}

interface MockIncidentRepository {
  getById: ReturnType<typeof vi.fn>;
  create?: ReturnType<typeof vi.fn>;
  getByTenantId?: ReturnType<typeof vi.fn>;
  getActiveByTenantId?: ReturnType<typeof vi.fn>;
  update?: ReturnType<typeof vi.fn>;
  delete?: ReturnType<typeof vi.fn>;
  findActiveWithinPerimeter?: ReturnType<typeof vi.fn>;
  findRecentActiveWithinPerimeter?: ReturnType<typeof vi.fn>;
}

interface MockNotificationQueueService {
  enqueueTransitions: ReturnType<typeof vi.fn>;
  close?: ReturnType<typeof vi.fn>;
}

interface MockLoiUpdateProcessorService {
  processLoiUpdate: ReturnType<typeof vi.fn>;
  close?: ReturnType<typeof vi.fn>;
}

interface MockLocationProcessorContainer {
  redisService: MockRedisService;
  cosmosService: MockCosmosService;
  perimeterStateService: MockPerimeterStateService;
  incidentPerimeterService: MockIncidentPerimeterService;
  reverseGeofenceService: MockReverseGeofenceService;
  rgiIndexService: MockRgiIndexService;
  incidentRepository: MockIncidentRepository;
  notificationQueueService: MockNotificationQueueService;
  loiUpdateProcessorService?: MockLoiUpdateProcessorService;
}

describe('LocationProcessorCoreService', () => {
  const config = {
    catchupMinDistanceMeters: 100,
    catchupMinIntervalMs: 60000,
    userLocationsGeohashPrecision: 5,
  };

  function buildContainer(): MockLocationProcessorContainer {
    return {
      redisService: {
        getAllFields: vi.fn(async () => Promise.resolve({} as Record<string, string>)),
        geoAdd: vi.fn(async () => Promise.resolve(1)),
        setField: vi.fn(async () => Promise.resolve(1)),
        expire: vi.fn(async () => Promise.resolve(1)),
      },
      cosmosService: {
        shouldEnqueue: vi.fn(async () => Promise.resolve(true)),
        enqueueNotification: vi.fn(async () => Promise.resolve(undefined)),
      },
      perimeterStateService: {
        checkPerimeterTransition: vi.fn(async () => Promise.resolve([] as unknown[])),
      },
      incidentPerimeterService: {
        findIncidentsWithinPerimeter: vi.fn(async () =>
          Promise.resolve([
            { incidentId: new UUID('22222222-2222-4222-8222-222222222222'), distanceMeters: 100 },
          ]),
        ),
        findRecentIncidentsWithinPerimeter: vi.fn(async () => Promise.resolve([] as unknown[])),
      },
      reverseGeofenceService: {
        findActiveIncidentsForUser: vi.fn(async () =>
          Promise.resolve([{ loiId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') }]),
        ),
      },
      rgiIndexService: {
        computeIncidentsForLoi: vi.fn(async () => Promise.resolve()),
      },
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
      loiUpdateProcessorService: {
        processLoiUpdate: vi.fn(async () => Promise.resolve()),
      },
    };
  }

  let container: MockLocationProcessorContainer;

  let svc: LocationProcessorCoreService;

  beforeEach(() => {
    container = buildContainer();
    vi.clearAllMocks();
    svc = new LocationProcessorCoreService(config, container as unknown as any);
  });

  it('processes valid events via processEvents method', async () => {
    const events = [
      { userId: '00000000-0000-0000-0000-000000000000', lat: 1, lon: 2, proximityKm: 1 },
    ];
    await svc.processEvents(events, { sourcePartitionId: '0' });
    expect(container.incidentPerimeterService.findIncidentsWithinPerimeter).toHaveBeenCalled();
    expect(container.redisService.geoAdd).toHaveBeenCalled();
    expect(container.rgiIndexService.computeIncidentsForLoi).toHaveBeenCalled();
  });

  it('processes valid events via processLocationEvents method', async () => {
    const events = [
      { userId: '00000000-0000-0000-0000-000000000000', lat: 1, lon: 2, proximityKm: 1 },
    ];
    await svc.processLocationEvents(events, { sourcePartitionId: '0' });
    expect(container.incidentPerimeterService.findIncidentsWithinPerimeter).toHaveBeenCalled();
    expect(container.redisService.geoAdd).toHaveBeenCalled();
    expect(container.rgiIndexService.computeIncidentsForLoi).toHaveBeenCalled();
  });

  it('returns early when no events in batch', async () => {
    await expect(svc.processEvents([], { sourcePartitionId: '0' })).resolves.toBeUndefined();
    expect(container.incidentPerimeterService.findIncidentsWithinPerimeter).not.toHaveBeenCalled();
  });

  it('skips invalid events', async () => {
    // Invalid payload should be filtered by inline guards
    await expect(
      svc.processEvents([{} as unknown as LocationEvent], { sourcePartitionId: '0' }),
    ).resolves.toBeUndefined();
    expect(container.incidentPerimeterService.findIncidentsWithinPerimeter).not.toHaveBeenCalled();
  });

  it('still computes RGI and writes to redis when shouldEnqueue=false (only notifications are gated)', async () => {
    container.cosmosService.shouldEnqueue = vi.fn(async () => {
      await Promise.resolve();
      return false;
    });
    await svc.processEvents(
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
    container.reverseGeofenceService.findActiveIncidentsForUser = vi.fn(async () =>
      Promise.resolve([] as Array<{ loiId: UUID }>),
    );
    await svc.processEvents(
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
    container.redisService.getAllFields = vi.fn(async () => {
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
    await svc.processEvents(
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

  it('continues processing when an incident lookup returns null (skipped item, no crash)', async () => {
    // Force repository to return undefined to trigger the error path inside processLocationEvent
    container.incidentRepository.getById = vi.fn(async () => {
      await Promise.resolve();
      return undefined;
    });
    await expect(
      svc.processEvents(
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
    // Assert side effect: nothing enqueued for missing incident
    expect(container.notificationQueueService.enqueueTransitions).not.toHaveBeenCalled();
  });

  it('executes catch-up path and enqueues notifications based on transitions', async () => {
    // No previous state -> force catch-up branch
    container.redisService.getAllFields = vi.fn(async () => {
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
          notificationType: 'entry',
          incidentId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
        },
        { shouldNotify: false, incidentId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2' },
      ];
    });

    await svc.processEvents(
      [{ userId: '00000000-0000-0000-0000-000000000000', lat: 1, lon: 2, proximityKm: 1 }],
      { sourcePartitionId: '0' },
    );

    expect(
      container.incidentPerimeterService.findRecentIncidentsWithinPerimeter,
    ).toHaveBeenCalled();
    expect(container.perimeterStateService.checkPerimeterTransition).toHaveBeenCalled();
    // We now batch via notificationQueueService; catch-up + main may both enqueue
    expect(container.notificationQueueService.enqueueTransitions).toHaveBeenCalled();
    // Catch-up state updated and TTL set
    expect(container.redisService.setField).toHaveBeenCalledWith(
      expect.stringContaining('user:catchup:'),
      'lat',
      '1',
    );
    expect(container.redisService.expire).toHaveBeenCalled();
  });

  it('handles error during catch-up transition processing without failing batch', async () => {
    container.redisService.getAllFields = vi.fn(async () => {
      await Promise.resolve();
      return {};
    });
    container.incidentPerimeterService.findRecentIncidentsWithinPerimeter = vi.fn(async () => {
      await Promise.resolve();
      return [{ incidentId: new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), distanceMeters: 30 }];
    });
    container.incidentRepository.getById = vi.fn(async () => {
      await Promise.resolve();
      return {
        radiusMeters: 500,
        incidentId: new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
      };
    });
    container.perimeterStateService.checkPerimeterTransition = vi.fn(async () => {
      await Promise.resolve();
      return [
        {
          shouldNotify: true,
          notificationType: 'exit',
          incidentId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        },
      ];
    });
    container.notificationQueueService.enqueueTransitions = vi.fn(async () => {
      await Promise.resolve();
      throw new Error('fail');
    });

    await expect(
      svc.processEvents(
        [{ userId: '00000000-0000-0000-0000-000000000000', lat: 1, lon: 2, proximityKm: 1 }],
        { sourcePartitionId: '0' },
      ),
    ).resolves.toBeUndefined();
    // Error handled; ensure we attempted batch enqueue
    expect(container.notificationQueueService.enqueueTransitions).toHaveBeenCalled();
  });

  it('returns early and skips downstream work when no incidents within proximity', async () => {
    container.incidentPerimeterService.findIncidentsWithinPerimeter = vi.fn(
      async (): Promise<Array<{ incidentId: UUID; distanceMeters: number }>> => {
        await Promise.resolve();
        return [] as Array<{ incidentId: UUID; distanceMeters: number }>;
      },
    );
    // Reset calls
    container.redisService.geoAdd!.mockClear();
    container.rgiIndexService.computeIncidentsForLoi.mockClear();
    container.redisService.setField!.mockClear();

    await svc.processEvents(
      [{ userId: '00000000-0000-0000-0000-000000000000', lat: 1, lon: 2, proximityKm: 1 }],
      { sourcePartitionId: '0' },
    );

    expect(container.redisService.geoAdd!).not.toHaveBeenCalled();
    expect(container.rgiIndexService.computeIncidentsForLoi).not.toHaveBeenCalled();
    // Catch-up updates may have written to hSet, but location storage should not
    const hsetCalls: unknown[][] = container.redisService.setField!.mock.calls;
    expect(
      hsetCalls.some(call => typeof call[0] === 'string' && call[0].startsWith('user:location:')),
    ).toBe(false);
  });

  it('processes LOI events when enabled in location stream', async () => {
    // Create a new service instance with LOI enabled
    const svc2 = new LocationProcessorCoreService(
      { ...config, enableLoiEventsInLocationStream: true },
      container as unknown as any,
    );
    // Late-bind LOI processor in new design
    svc2.setLoiUpdateProcessorService(container.loiUpdateProcessorService as unknown as any);
    // Provide a payload that fails location guard but passes LOI guard
    const loiPayload = {
      loiId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      userId: '00000000-0000-0000-0000-000000000000',
      lat: 1,
      lon: 2,
      radiusMeters: 25,
      enabled: true,
    };

    await svc2.processEvents([loiPayload], { sourcePartitionId: '0' });
    expect(container.loiUpdateProcessorService!.processLoiUpdate).toHaveBeenCalledWith(loiPayload);
  });

  it('warns when LOI events present but loiUpdateProcessorService is not configured', async () => {
    const svc2 = new LocationProcessorCoreService(
      { ...config, enableLoiEventsInLocationStream: true },
      { ...container, loiUpdateProcessorService: undefined } as unknown as any,
    );
    const loiPayload = {
      loiId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      userId: '00000000-0000-0000-0000-000000000000',
      lat: 1,
      lon: 2,
      radiusMeters: 25,
      enabled: true,
    };

    await expect(
      svc2.processEvents([loiPayload], { sourcePartitionId: '0' }),
    ).resolves.toBeUndefined();
    // Should not crash, but should skip LOI processing
  });

  // Test LOI event validation failures
  it('filters out invalid LOI events', async () => {
    const svc2 = new LocationProcessorCoreService(
      { ...config, enableLoiEventsInLocationStream: true },
      container as unknown as any,
    );
    svc2.setLoiUpdateProcessorService(container.loiUpdateProcessorService as unknown as any);

    const invalidLoiEvents = [
      {
        // Missing loiId
        userId: '00000000-0000-0000-0000-000000000000',
        lat: 1,
        lon: 2,
        radiusMeters: 25,
        enabled: true,
      },
      {
        // Invalid lat/lon
        loiId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        userId: '00000000-0000-0000-0000-000000000000',
        lat: 91,
        lon: 181,
        radiusMeters: 25,
        enabled: true,
      },
      {
        // Invalid radius
        loiId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        userId: '00000000-0000-0000-0000-000000000000',
        lat: 1,
        lon: 2,
        radiusMeters: 0,
        enabled: true,
      },
      {
        // Missing enabled flag
        loiId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        userId: '00000000-0000-0000-0000-000000000000',
        lat: 1,
        lon: 2,
        radiusMeters: 25,
      },
    ];

    await svc2.processEvents(invalidLoiEvents);
    expect(container.loiUpdateProcessorService!.processLoiUpdate).not.toHaveBeenCalled();
  });

  // Test error handling in LOI processing
  it('handles errors in LOI update processing', async () => {
    const svc2 = new LocationProcessorCoreService(
      { ...config, enableLoiEventsInLocationStream: true },
      container as unknown as any,
    );
    svc2.setLoiUpdateProcessorService(container.loiUpdateProcessorService as unknown as any);

    // Mock processor to throw error
    container.loiUpdateProcessorService!.processLoiUpdate = vi
      .fn()
      .mockRejectedValue(new Error('LOI processing error'));

    const validLoiEvent = {
      loiId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      userId: '00000000-0000-0000-0000-000000000000',
      lat: 1,
      lon: 2,
      radiusMeters: 25,
      enabled: true,
    };

    await expect(svc2.processEvents([validLoiEvent])).resolves.toBeUndefined();
    expect(container.loiUpdateProcessorService!.processLoiUpdate).toHaveBeenCalledWith(
      validLoiEvent,
    );
  });

  // Test edge cases in LOI event fields
  it('handles edge cases in LOI event fields', async () => {
    const svc2 = new LocationProcessorCoreService(
      { ...config, enableLoiEventsInLocationStream: true },
      container as unknown as any,
    );
    svc2.setLoiUpdateProcessorService(container.loiUpdateProcessorService as unknown as any);

    const edgeCaseEvents = [
      {
        // Minimum valid radius
        loiId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        userId: '00000000-0000-0000-0000-000000000000',
        lat: 0,
        lon: 0,
        radiusMeters: 1,
        enabled: true,
      },
      {
        // Maximum latitude/longitude
        loiId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        userId: '00000000-0000-0000-0000-000000000000',
        lat: 90,
        lon: 180,
        radiusMeters: 1000,
        enabled: true,
      },
      {
        // Minimum latitude/longitude
        loiId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        userId: '00000000-0000-0000-0000-000000000000',
        lat: -90,
        lon: -180,
        radiusMeters: 1000,
        enabled: true,
      },
    ];

    await svc2.processEvents(edgeCaseEvents);
    expect(container.loiUpdateProcessorService!.processLoiUpdate).toHaveBeenCalledTimes(3);
  });

  // Test RGI error handling
  it('handles errors in RGI service', async () => {
    container.reverseGeofenceService.findActiveIncidentsForUser = vi
      .fn()
      .mockRejectedValue(new Error('RGI service error'));

    const events = [
      { userId: '00000000-0000-0000-0000-000000000000', lat: 1, lon: 2, proximityKm: 1 },
    ];

    await expect(svc.processEvents(events)).resolves.toBeUndefined();
    expect(container.rgiIndexService.computeIncidentsForLoi).not.toHaveBeenCalled();
    // Should still have processed the main location event
    expect(container.incidentPerimeterService.findIncidentsWithinPerimeter).toHaveBeenCalled();
  });

  // Test RGI computeIncidentsForLoi error handling
  it('handles errors in RGI index computation', async () => {
    container.rgiIndexService.computeIncidentsForLoi = vi
      .fn()
      .mockRejectedValue(new Error('RGI computation error'));

    const events = [
      { userId: '00000000-0000-0000-0000-000000000000', lat: 1, lon: 2, proximityKm: 1 },
    ];

    await expect(svc.processEvents(events)).resolves.toBeUndefined();
    // Should have attempted to compute RGI
    expect(container.rgiIndexService.computeIncidentsForLoi).toHaveBeenCalled();
    // Should still have completed location processing
    expect(container.incidentPerimeterService.findIncidentsWithinPerimeter).toHaveBeenCalled();
  });

  // Test edge cases in incident lookup for RGI
  it('handles null and undefined incident lookup results', async () => {
    container.incidentRepository.getById = vi.fn().mockResolvedValue(null);

    container.reverseGeofenceService.findActiveIncidentsForUser = vi
      .fn()
      .mockResolvedValue([
        { loiId: new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') },
        { loiId: new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') },
      ]);

    const events = [
      { userId: '00000000-0000-0000-0000-000000000000', lat: 1, lon: 2, proximityKm: 1 },
    ];

    await expect(svc.processEvents(events)).resolves.toBeUndefined();
    // Should still try to compute RGI for each LOI
    expect(container.rgiIndexService.computeIncidentsForLoi).toHaveBeenCalledTimes(2);
  });

  // Test invalid user UUID handling in RGI
  it('skips RGI updates for invalid user UUIDs', async () => {
    const events = [{ userId: 'not-a-uuid', lat: 1, lon: 2, proximityKm: 1 }];

    await svc.processEvents(events);
    expect(container.reverseGeofenceService.findActiveIncidentsForUser).not.toHaveBeenCalled();
    expect(container.rgiIndexService.computeIncidentsForLoi).not.toHaveBeenCalled();
  });

  // Test catch-up distance calculation edge cases
  it('correctly calculates distance for catch-up guardrail', async () => {
    const now = Date.now();
    // Test only cases where time is NOT stale to isolate distance check
    const testCases = [
      {
        // Small distance (10 meters), shouldn't trigger catch-up
        last: { lat: '1.0', lon: '1.0', timestamp: String(now - 1000) }, // Recent timestamp
        current: { lat: 1.00005, lon: 1.00005 }, // ~10 meters at equator
        shouldTrigger: false,
      },
      {
        // Distance just under threshold (~80 meters)
        last: { lat: '1.0', lon: '1.0', timestamp: String(now - 1000) },
        current: { lat: 1.0005, lon: 1.0005 },
        shouldTrigger: false,
      },
      {
        // Large distance (~11km), should trigger catch-up
        last: { lat: '1.0', lon: '1.0', timestamp: String(now - 1000) },
        current: { lat: 1.1, lon: 1.0 },
        shouldTrigger: true,
      },
      {
        // No previous state, should trigger catch-up
        last: {},
        current: { lat: 1.0, lon: 1.0 },
        shouldTrigger: true,
      },
    ];

    for (const test of testCases) {
      // Reset mocks
      vi.clearAllMocks();
      container.redisService.getAllFields = vi.fn().mockResolvedValue(test.last);

      await svc.processEvents([
        {
          userId: '00000000-0000-0000-0000-000000000000',
          ...test.current,
          proximityKm: 1,
        },
      ]);

      if (test.shouldTrigger) {
        expect(
          container.incidentPerimeterService.findRecentIncidentsWithinPerimeter,
        ).toHaveBeenCalled();
      } else {
        expect(
          container.incidentPerimeterService.findRecentIncidentsWithinPerimeter,
        ).not.toHaveBeenCalled();
      }
    }
  });

  // Test timestamp validation in catch-up guardrail
  it('validates timestamps for catch-up guardrail', async () => {
    const now = Date.now();
    // Test cases to isolate timestamp logic (using very close distances)
    const testCases = [
      {
        // Recent timestamp, shouldn't trigger regardless of distance
        last: {
          lat: '1.0',
          lon: '1.0',
          timestamp: String(now - config.catchupMinIntervalMs + 1000), // 1 second under threshold
        },
        shouldTrigger: false,
      },
      {
        // Old timestamp, should trigger
        last: {
          lat: '1.0',
          lon: '1.0',
          timestamp: String(now - config.catchupMinIntervalMs - 1000), // 1 second over threshold
        },
        shouldTrigger: true,
      },
      {
        // Invalid timestamp should treat as old
        last: {
          lat: '1.0',
          lon: '1.0',
          timestamp: 'invalid',
        },
        shouldTrigger: true,
      },
    ];

    // Mock nearby incidents to focus on timestamp
    container.incidentPerimeterService.findRecentIncidentsWithinPerimeter = vi
      .fn()
      .mockResolvedValue([
        {
          incidentId: new UUID('22222222-2222-4222-8222-222222222222'),
          distanceMeters: 50,
        },
      ]);

    // Mock incident lookup to avoid null incident error
    container.incidentRepository.getById = vi.fn().mockResolvedValue({
      radiusMeters: 1000,
      incidentId: new UUID('22222222-2222-4222-8222-222222222222'),
    });

    for (const test of testCases) {
      // Reset mocks
      vi.clearAllMocks();
      container.redisService.getAllFields = vi.fn().mockResolvedValue(test.last);

      await svc.processEvents([
        {
          userId: '00000000-0000-0000-0000-000000000000',
          lat: 1.00001, // Very small movement (~1 meter)
          lon: 1.00001,
          proximityKm: 1,
        },
      ]);

      if (test.shouldTrigger) {
        expect(
          container.incidentPerimeterService.findRecentIncidentsWithinPerimeter,
        ).toHaveBeenCalled();
      } else {
        expect(
          container.incidentPerimeterService.findRecentIncidentsWithinPerimeter,
        ).not.toHaveBeenCalled();
      }
    }
  });

  // Test Redis error handling in catch-up guardrail
  it('handles Redis errors in catch-up guardrail', async () => {
    // Test Redis read error
    container.redisService.getAllFields = vi.fn().mockRejectedValue(new Error('Redis read error'));

    await expect(
      svc.processEvents([
        {
          userId: '00000000-0000-0000-0000-000000000000',
          lat: 1.0,
          lon: 1.0,
          proximityKm: 1,
        },
      ]),
    ).resolves.toBeUndefined();

    // Should still process the event even if catch-up fails
    expect(container.incidentPerimeterService.findIncidentsWithinPerimeter).toHaveBeenCalled();

    // Test Redis write error
    container.redisService.getAllFields = vi.fn().mockResolvedValue({});
    container.redisService.setField = vi.fn().mockRejectedValue(new Error('Redis write error'));

    await expect(
      svc.processEvents([
        {
          userId: '00000000-0000-0000-0000-000000000000',
          lat: 1.0,
          lon: 1.0,
          proximityKm: 1,
        },
      ]),
    ).resolves.toBeUndefined();

    // Should still complete processing even if Redis update fails
    expect(container.incidentPerimeterService.findIncidentsWithinPerimeter).toHaveBeenCalled();
  });

  it('handles errors in individual event processing gracefully', async () => {
    container.incidentPerimeterService.findIncidentsWithinPerimeter = vi.fn(async () => {
      await Promise.resolve();
      throw new Error('Service error');
    });

    await expect(
      svc.processEvents(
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
    // Error should be logged but not crash the batch
  });

  it('processes multiple events in batch', async () => {
    const events = [
      { userId: '00000000-0000-0000-0000-000000000000', lat: 1, lon: 2, proximityKm: 1 },
      { userId: '11111111-1111-4111-8111-111111111111', lat: 3, lon: 4, proximityKm: 2 },
    ];

    await svc.processEvents(events, { sourcePartitionId: '0' });

    expect(container.incidentPerimeterService.findIncidentsWithinPerimeter).toHaveBeenCalledTimes(
      2,
    );
    expect(container.redisService.geoAdd).toHaveBeenCalledTimes(2);
  });

  it('handles mixed valid and invalid events in batch', async () => {
    const events: LocationEvent[] = [
      { userId: '00000000-0000-0000-0000-000000000000', lat: 1, lon: 2, proximityKm: 1 },
      {} as unknown as LocationEvent, // Invalid event
      { userId: '11111111-1111-4111-8111-111111111111', lat: 3, lon: 4, proximityKm: 2 },
    ];

    await svc.processEvents(events, { sourcePartitionId: '0' });

    // Should process 2 valid events
    expect(container.incidentPerimeterService.findIncidentsWithinPerimeter).toHaveBeenCalledTimes(
      2,
    );
  });

  it('uses default proximityKm when not provided', async () => {
    const events = [{ userId: '00000000-0000-0000-0000-000000000000', lat: 1, lon: 2 }];

    await svc.processEvents(events, { sourcePartitionId: '0' });

    expect(container.incidentPerimeterService.findIncidentsWithinPerimeter).toHaveBeenCalledWith(
      1,
      2,
      2000, // Default proximityKm = 2, converted to meters
    );
  });

  it('handles missing partitionId in meta', async () => {
    const events = [
      { userId: '00000000-0000-0000-0000-000000000000', lat: 1, lon: 2, proximityKm: 1 },
    ];

    await expect(svc.processEvents(events)).resolves.toBeUndefined();
    expect(container.incidentPerimeterService.findIncidentsWithinPerimeter).toHaveBeenCalled();
  });

  // Test invalid UUID handling
  it('skips transition checks for invalid UUID but still processes event', async () => {
    const events = [{ userId: 'not-a-uuid', lat: 1, lon: 2, proximityKm: 1 }];

    container.incidentPerimeterService.findIncidentsWithinPerimeter = vi
      .fn()
      .mockResolvedValue([
        { incidentId: new UUID('11111111-1111-4111-8111-111111111111'), distanceMeters: 100 },
      ]);

    await svc.processEvents(events);
    // Should still try to find incidents
    expect(container.incidentPerimeterService.findIncidentsWithinPerimeter).toHaveBeenCalled();
    // But should skip transition checks due to invalid UUID
    expect(container.perimeterStateService.checkPerimeterTransition).not.toHaveBeenCalled();
    expect(container.notificationQueueService.enqueueTransitions).not.toHaveBeenCalled();
  });

  // Test lat/lon validation edge cases
  it('validates latitude and longitude bounds', async () => {
    const invalidEvents = [
      { userId: '00000000-0000-0000-0000-000000000000', lat: 91, lon: 0, proximityKm: 1 }, // Invalid lat
      { userId: '00000000-0000-0000-0000-000000000000', lat: -91, lon: 0, proximityKm: 1 }, // Invalid lat
      { userId: '00000000-0000-0000-0000-000000000000', lat: 0, lon: 181, proximityKm: 1 }, // Invalid lon
      { userId: '00000000-0000-0000-0000-000000000000', lat: 0, lon: -181, proximityKm: 1 }, // Invalid lon
    ];

    await svc.processEvents(invalidEvents);
    expect(container.incidentPerimeterService.findIncidentsWithinPerimeter).not.toHaveBeenCalled();
  });

  // Test Redis persistence error handling
  it('continues processing when Redis persistence fails', async () => {
    container.redisService.geoAdd = vi.fn().mockRejectedValue(new Error('Redis error'));

    const events = [
      { userId: '00000000-0000-0000-0000-000000000000', lat: 1, lon: 2, proximityKm: 1 },
    ];

    await expect(svc.processEvents(events)).resolves.toBeUndefined();
    // Should still process the location event even if Redis persistence fails
    expect(container.incidentPerimeterService.findIncidentsWithinPerimeter).toHaveBeenCalled();
  });

  // Test Redis key expiration handling
  it('sets correct TTL on cache keys', async () => {
    const events = [
      { userId: '00000000-0000-0000-0000-000000000000', lat: 1, lon: 2, proximityKm: 1 },
    ];

    await svc.processEvents(events);

    // Verify location key TTL
    expect(container.redisService.expire).toHaveBeenCalledWith(
      expect.stringContaining('user:location:'),
      86400, // 24 hours
    );

    // Verify catch-up key TTL
    expect(container.redisService.expire).toHaveBeenCalledWith(
      expect.stringContaining('user:catchup:'),
      86400,
    );
  });
});
