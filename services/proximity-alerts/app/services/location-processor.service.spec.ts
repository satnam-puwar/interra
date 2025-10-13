import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocationProcessorService } from './location-processor.service.js';

vi.mock('@azure/event-hubs', () => ({
  EventHubConsumerClient: class {
    constructor(public group: string, public cs: string, public name: string) {}
    subscribe = vi.fn(() => ({ close: vi.fn(async () => {}) }));
    close = vi.fn(async () => {});
    getEventHubProperties = vi.fn(async () => ({ name: 'locations-eh' }));
  }
}));

describe('LocationProcessorService', () => {
  const config = {
    connectionString: 'Endpoint=sb://test/;SharedAccessKeyName=x;SharedAccessKey=y;',
    eventHubName: 'locations-eh',
    consumerGroup: '$Default',
    maxBatchSize: 50,
    maxWaitTimeInSeconds: 5,
  };

  const container = {
    redisService: {
      geoAdd: vi.fn(async () => 1),
      hSet: vi.fn(async () => 1),
      client: { expire: vi.fn(async () => 1) },
    },
    cosmosService: { shouldEnqueue: vi.fn(async () => true) },
    incidentPerimeterService: { findIncidentsWithinPerimeter: vi.fn(async () => [{ incidentId: 'i1', distanceMeters: 100 }]) },
    reverseGeofenceService: { findActiveIncidentsForUser: vi.fn(async () => [{ loiId: 'l1' }]) },
    rgiIndexService: { computeIncidentsForLoi: vi.fn(async () => {}) },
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
    // invoke private method via any for unit scope
    const events = [{ body: { userId: 'u1', lat: 1, lon: 2, proximityKm: 1 } }];
    // @ts-ignore accessing private for unit test
    await (svc as any).processLocationEvents(events, { partitionId: '0' });
    expect(container.incidentPerimeterService.findIncidentsWithinPerimeter).toHaveBeenCalled();
    expect(container.redisService.geoAdd).toHaveBeenCalled();
    expect(container.rgiIndexService.computeIncidentsForLoi).toHaveBeenCalled();
  });
});


