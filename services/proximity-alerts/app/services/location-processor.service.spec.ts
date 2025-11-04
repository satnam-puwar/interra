import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocationProcessorService } from './location-processor.service';
import { UUID } from '@intterra/shared-domain/value-objects';
// validators have been removed; tests now rely on inline guards in core service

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
  loiUpdateProcessorService: MockLoiUpdateProcessorService;
}

// Type for accessing private methods in tests
interface LocationProcessorServicePrivate {
  processLocationEvents(events: unknown[], context: { sourcePartitionId: string }): Promise<void>;
  consumerClient: {
    getEventHubProperties(): Promise<{ name: string }>;
  };
}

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

  const container: MockLocationProcessorContainer = {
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

  let svc: LocationProcessorService;

  beforeEach(() => {
    vi.clearAllMocks();
    svc = new LocationProcessorService(config, container as unknown as any);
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
    // Access private method for unit test
    await (svc as unknown as LocationProcessorServicePrivate).processLocationEvents(events, {
      sourcePartitionId: '0',
    });
    expect(container.incidentPerimeterService.findIncidentsWithinPerimeter).toHaveBeenCalled();
    expect(container.redisService.geoAdd).toHaveBeenCalled();
    expect(container.rgiIndexService.computeIncidentsForLoi).toHaveBeenCalled();
  });

  it('returns early when no events in batch', async () => {
    // Access private method for unit test
    await expect(
      (svc as unknown as LocationProcessorServicePrivate).processLocationEvents([], {
        sourcePartitionId: '0',
      }),
    ).resolves.toBeUndefined();
  });

  it('skips invalid events', async () => {
    // Invalid payload should be filtered by inline guards
    // Access private method for unit test
    await expect(
      (svc as unknown as LocationProcessorServicePrivate).processLocationEvents([{}], {
        sourcePartitionId: '0',
      }),
    ).resolves.toBeUndefined();
  });

  it('still computes RGI and writes to redis when shouldEnqueue=false (only notifications are gated)', async () => {
    container.cosmosService.shouldEnqueue = vi.fn(async () => {
      await Promise.resolve();
      return false;
    });
    // Access private method for unit test
    await (svc as unknown as LocationProcessorServicePrivate).processLocationEvents(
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
    // Access private method for unit test
    await (svc as unknown as LocationProcessorServicePrivate).processLocationEvents(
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
    // Access private method for unit test
    await (svc as unknown as LocationProcessorServicePrivate).processLocationEvents(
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
    // Access private method for unit test
    await expect(
      (svc as unknown as LocationProcessorServicePrivate).processLocationEvents(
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

  it('does not compute RGI when reverse geofence returns empty', async () => {
    container.reverseGeofenceService.findActiveIncidentsForUser = vi.fn(
      async (): Promise<Array<{ loiId: UUID }>> => {
        await Promise.resolve();
        return [] as Array<{ loiId: UUID }>;
      },
    );
    // Access private method for unit test
    await (svc as unknown as LocationProcessorServicePrivate).processLocationEvents(
      [{ userId: 'u1', lat: 1, lon: 2, proximityKm: 1 }],
      {
        sourcePartitionId: '0',
      },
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
    // Access private method for unit test
    await (svc as unknown as LocationProcessorServicePrivate).processLocationEvents(
      [{ userId: 'u1', lat: 1, lon: 2, proximityKm: 1 }],
      {
        sourcePartitionId: '0',
      },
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
    // Access private method for unit test
    await expect(
      (svc as unknown as LocationProcessorServicePrivate).processLocationEvents(
        [{ userId: 'u1', lat: 1, lon: 2, proximityKm: 1 }],
        {
          sourcePartitionId: '0',
        },
      ),
    ).resolves.toBeUndefined();
    expect(container.notificationQueueService.enqueueTransitions).not.toHaveBeenCalled();
  });

  it('throws when start called twice', async () => {
    await svc.start();
    await expect(svc.start()).rejects.toThrow('already running');
    await svc.stop();
  });

  it('healthCheck throws when consumer fails', async () => {
    // Access private consumer for test
    (svc as unknown as LocationProcessorServicePrivate).consumerClient.getEventHubProperties =
      vi.fn(async () => Promise.reject(new Error('down')));
    await expect(svc.healthCheck()).rejects.toThrow('health check failed');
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

    // Access private method for test
    await (svc as unknown as LocationProcessorServicePrivate).processLocationEvents(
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
    container.redisService.getAllFields = vi.fn(async () => Promise.resolve({}));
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
    container.notificationQueueService.enqueueTransitions = vi.fn(async () => {
      await Promise.resolve();
      throw new Error('fail');
    });

    // Access private method for test
    await expect(
      (svc as unknown as LocationProcessorServicePrivate).processLocationEvents(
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

    // Access private method for test
    await (svc as unknown as LocationProcessorServicePrivate).processLocationEvents(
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
    const svc2 = new LocationProcessorService(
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

    // Access private method for test
    await (svc2 as unknown as LocationProcessorServicePrivate).processLocationEvents([loiPayload], {
      sourcePartitionId: '0',
    });
    expect(container.loiUpdateProcessorService.processLoiUpdate).toHaveBeenCalledWith(loiPayload);
  });

  it('handles health check failure', async () => {
    const container: MockLocationProcessorContainer = {
      redisService: {
        geoAdd: vi.fn(),
        setField: vi.fn(),
        getField: vi.fn(),
        getAllFields: vi.fn(),
        deleteField: vi.fn(),
        incrementWithTtl: vi.fn(),
        connect: vi.fn(async () => Promise.resolve()),
        close: vi.fn(async () => Promise.resolve()),
        healthCheck: vi.fn(async () => Promise.resolve()),
      },
      cosmosService: {
        enqueueNotification: vi.fn(),
        verifyInfrastructure: vi.fn(),
        close: vi.fn(async () => Promise.resolve()),
      },
      perimeterStateService: {
        upsertState: vi.fn(),
        getState: vi.fn(),
        deleteState: vi.fn(),
        getActiveStatesForUser: vi.fn(),
        close: vi.fn(async () => Promise.resolve()),
      },
      incidentPerimeterService: {
        findActiveWithinPerimeter: vi.fn(),
        close: vi.fn(async () => Promise.resolve()),
      },
      reverseGeofenceService: {
        findActiveIncidentsForUser: vi.fn(),
        close: vi.fn(async () => Promise.resolve()),
      },
      rgiIndexService: {
        computeIncidentsForLoi: vi.fn(),
        close: vi.fn(async () => Promise.resolve()),
      },
      incidentRepository: {
        getById: vi.fn(),
        create: vi.fn(),
        getByTenantId: vi.fn(),
        getActiveByTenantId: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
        findActiveWithinPerimeter: vi.fn(),
        findRecentActiveWithinPerimeter: vi.fn(),
      },
      notificationQueueService: {
        enqueueTransitions: vi.fn(),
        close: vi.fn(async () => Promise.resolve()),
      },
      loiUpdateProcessorService: {
        processLoiUpdate: vi.fn(),
        close: vi.fn(async () => Promise.resolve()),
      },
    };

    const svc = new LocationProcessorService(
      { ...config, enableLoiEventsInLocationStream: false },
      container as unknown as any,
    );

    // Mock the consumer client to throw an error
    (svc as unknown as LocationProcessorServicePrivate).consumerClient.getEventHubProperties =
      vi.fn(() => {
        throw new Error('Event Hub connection failed');
      });

    await expect(svc.healthCheck()).rejects.toThrow(
      'Event Hub consumer health check failed: Event Hub connection failed',
    );
  });

  it('handles non-Error objects in health check', async () => {
    const container: MockLocationProcessorContainer = {
      redisService: {
        geoAdd: vi.fn(),
        setField: vi.fn(),
        getField: vi.fn(),
        getAllFields: vi.fn(),
        deleteField: vi.fn(),
        incrementWithTtl: vi.fn(),
        connect: vi.fn(async () => Promise.resolve()),
        close: vi.fn(async () => Promise.resolve()),
        healthCheck: vi.fn(async () => Promise.resolve()),
      },
      cosmosService: {
        enqueueNotification: vi.fn(),
        verifyInfrastructure: vi.fn(),
        close: vi.fn(async () => Promise.resolve()),
      },
      perimeterStateService: {
        upsertState: vi.fn(),
        getState: vi.fn(),
        deleteState: vi.fn(),
        getActiveStatesForUser: vi.fn(),
        close: vi.fn(async () => Promise.resolve()),
      },
      incidentPerimeterService: {
        findActiveWithinPerimeter: vi.fn(),
        close: vi.fn(async () => Promise.resolve()),
      },
      reverseGeofenceService: {
        findActiveIncidentsForUser: vi.fn(),
        close: vi.fn(async () => Promise.resolve()),
      },
      rgiIndexService: {
        computeIncidentsForLoi: vi.fn(),
        close: vi.fn(async () => Promise.resolve()),
      },
      incidentRepository: {
        getById: vi.fn(),
        create: vi.fn(),
        getByTenantId: vi.fn(),
        getActiveByTenantId: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
        findActiveWithinPerimeter: vi.fn(),
        findRecentActiveWithinPerimeter: vi.fn(),
      },
      notificationQueueService: {
        enqueueTransitions: vi.fn(),
        close: vi.fn(async () => Promise.resolve()),
      },
      loiUpdateProcessorService: {
        processLoiUpdate: vi.fn(),
        close: vi.fn(async () => Promise.resolve()),
      },
    };

    const svc = new LocationProcessorService(
      { ...config, enableLoiEventsInLocationStream: false },
      container as unknown as any,
    );

    // Mock the consumer client to throw a non-Error object
    (svc as unknown as LocationProcessorServicePrivate).consumerClient.getEventHubProperties =
      vi.fn(() => {
        throw 'String error'; // Non-Error object
      });

    await expect(svc.healthCheck()).rejects.toThrow(
      'Event Hub consumer health check failed: Unknown error',
    );
  });

  it('start fails: subscribe throws; attempts cleanup and rethrows (client close fails)', async () => {
    // Override subscribe to throw and close to throw to hit nested catch branches
    const anySvc = svc as unknown as any;
    anySvc.consumerClient.subscribe = vi.fn(() => {
      throw new Error('subscribe fail');
    });
    anySvc.consumerClient.close = vi.fn(() => {
      throw new Error('close fail');
    });

    await expect(svc.start()).rejects.toThrow('subscribe fail');
    // Since close threw, consumerClient remains defined (cleanup partially failed)
    expect(anySvc.consumerClient).toBeDefined();
  });

  it('start fails: subscribe throws; cleans up client successfully', async () => {
    // New instance to isolate mocked methods
    const svc2 = new LocationProcessorService(config, container as unknown as any);
    const anySvc2 = svc2 as unknown as any;
    anySvc2.consumerClient.subscribe = vi.fn(() => {
      throw new Error('subscribe blew up');
    });
    const closeSpy = vi.fn(async () => Promise.resolve());
    anySvc2.consumerClient.close = closeSpy;

    await expect(svc2.start()).rejects.toThrow('subscribe blew up');
    // On successful close, service should clear the reference
    expect(anySvc2.consumerClient).toBeUndefined();
    expect(closeSpy).toHaveBeenCalled();
  });

  it('processEvents proxies to processLocationEvents', async () => {
    const events = [
      { userId: '00000000-0000-0000-0000-000000000000', lat: 1, lon: 2, proximityKm: 1 },
    ];
    const meta = { sourcePartitionId: 'proxy' };
    const spy = vi
      .spyOn((svc as unknown as any).core, 'processLocationEvents')
      .mockResolvedValueOnce(undefined as unknown as void);

    await expect(svc.processEvents(events as any, meta)).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalledWith(events, meta);
  });
});
