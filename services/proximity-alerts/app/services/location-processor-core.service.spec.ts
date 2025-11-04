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
        getAllFields: vi.fn(async () => {
          await Promise.resolve();
          return {} as Record<string, string>;
        }),
        geoAdd: vi.fn(async () => {
          await Promise.resolve();
          return 1;
        }),
        setField: vi.fn(async () => {
          await Promise.resolve();
          return 1;
        }),
        expire: vi.fn(async () => {
          await Promise.resolve();
          return 1;
        }),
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
    container.reverseGeofenceService.findActiveIncidentsForUser = vi.fn(
      async (): Promise<Array<{ loiId: UUID }>> => {
        await Promise.resolve();
        return [] as Array<{ loiId: UUID }>;
      },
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
});
