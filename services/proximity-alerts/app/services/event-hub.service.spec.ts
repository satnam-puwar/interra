import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EventHubService } from './event-hub.service';

// Type definitions for EventHub mock interfaces
interface MockEventDataBatch {
  count: number;
  sizeInBytes: number;
  maxSizeInBytes: number;
  tryAdd(): boolean;
}

interface MockEventHubProducerClient {
  connectionString: string;
  name: string;
  createBatch(): Promise<MockEventDataBatch>;
  sendBatch(): Promise<void>;
  getEventHubProperties(): Promise<{ name: string }>;
  close(): Promise<void>;
}

// Mock the EventHub module at the top level
vi.mock('@azure/event-hubs', () => {
  const defaultCreateBatch = vi.fn(async (): Promise<MockEventDataBatch> => {
    await Promise.resolve();
    return {
      count: 1,
      sizeInBytes: 0,
      maxSizeInBytes: 1024,
      tryAdd: vi.fn().mockReturnValue(true),
    };
  });

  class EventHubProducerClient implements MockEventHubProducerClient {
    constructor(
      public connectionString: string,
      public name: string,
    ) {}

    async createBatch(): Promise<MockEventDataBatch> {
      void this.name;
      return await defaultCreateBatch();
    }

    async sendBatch(): Promise<void> {
      void this.name;
      await Promise.resolve();
    }

    async getEventHubProperties(): Promise<{ name: string }> {
      await Promise.resolve();
      return { name: this.name };
    }

    async close(): Promise<void> {
      void this.name;
      await Promise.resolve();
    }
  }

  return { EventHubProducerClient };
});

describe('EventHubService', () => {
  const conn = 'Endpoint=sb://test/;SharedAccessKeyName=x;SharedAccessKey=y;EntityPath=z';
  let svc: EventHubService;

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    svc = new EventHubService(conn, 'incidents-eh', 'locations-eh');
  });

  it('publishes an incident', async () => {
    await expect(
      svc.publishIncident({ tenantId: 't', name: 'n', lat: 1, lon: 2, radiusMeters: 100 }),
    ).resolves.toBeUndefined();
  });

  it('throws when incident cannot be added to batch', async () => {
    const mod = await import('@azure/event-hubs');
    vi.spyOn(
      (mod as unknown as { EventHubProducerClient: typeof MockEventHubProducerClient })
        .EventHubProducerClient.prototype,
      'createBatch',
    ).mockResolvedValue({
      count: 0,
      sizeInBytes: 0,
      maxSizeInBytes: 1024,
      tryAdd: vi.fn(() => false),
    });

    const local = new EventHubService(conn, 'incidents-eh', 'locations-eh');
    await expect(
      local.publishIncident({ tenantId: 't', name: 'n', lat: 1, lon: 2, radiusMeters: 1 }),
    ).rejects.toThrow(/Failed to add incident event/);
  });

  it('publishes a location', async () => {
    await expect(svc.publishLocation({ userId: 'u', lat: 1, lon: 2 })).resolves.toBeUndefined();
  });

  it('throws when location cannot be added to batch', async () => {
    const mod = await import('@azure/event-hubs');
    vi.spyOn(
      (mod as unknown as { EventHubProducerClient: typeof MockEventHubProducerClient })
        .EventHubProducerClient.prototype,
      'createBatch',
    ).mockResolvedValue({
      count: 0,
      sizeInBytes: 0,
      maxSizeInBytes: 1024,
      tryAdd: vi.fn(() => false),
    });

    const local = new EventHubService(conn, 'incidents-eh', 'locations-eh');
    await expect(local.publishLocation({ userId: 'u', lat: 1, lon: 2 })).rejects.toThrow(
      /Cannot send empty batch|Failed to add location event/,
    );
  });

  it('healthCheck calls producers and throws on failure', async () => {
    await expect(svc.healthCheck()).resolves.toBeUndefined();

    const mod = await import('@azure/event-hubs');
    vi.spyOn(
      (mod as unknown as { EventHubProducerClient: typeof MockEventHubProducerClient })
        .EventHubProducerClient.prototype,
      'getEventHubProperties',
    ).mockRejectedValue(new Error('down'));

    await expect(svc.healthCheck()).rejects.toThrow(/Event Hub connectivity failed: down/);
  });

  it('close closes both producers', async () => {
    const mod = await import('@azure/event-hubs');
    const closeSpy = vi.spyOn(
      (mod as unknown as { EventHubProducerClient: typeof MockEventHubProducerClient })
        .EventHubProducerClient.prototype,
      'close',
    );
    await svc.close();
    expect(closeSpy).toHaveBeenCalledTimes(2);
  });
});
