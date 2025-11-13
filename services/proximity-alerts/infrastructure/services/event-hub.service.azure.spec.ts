import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BadValueError } from '@intterra/errors';
import { AzureEventPublisher } from '@infrastructure/services/event-hub.service.azure';
import type { EventHubProducerClient } from '@azure/event-hubs';

// Type definitions for EventHub mock interfaces
interface MockEventDataBatch {
  count: number;
  sizeInBytes: number;
  maxSizeInBytes: number;
  tryAdd(): boolean;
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

  class EventHubProducerClient {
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

describe('AzureEventPublisher', () => {
  const conn = 'Endpoint=sb://test/;SharedAccessKeyName=x;SharedAccessKey=y;EntityPath=z';
  let svc: AzureEventPublisher<unknown>;
  let mockProducer: EventHubProducerClient;

  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    const mod = await import('@azure/event-hubs');
    mockProducer = new mod.EventHubProducerClient(conn, 'locations-eh');
    svc = new AzureEventPublisher(mockProducer);
  });

  it('publishes a location', async () => {
    await expect(svc.publish({ userId: 'u', lat: 1, lon: 2 })).resolves.toBeUndefined();
  });

  it('throws when location cannot be added to batch', async () => {
    const mod = await import('@azure/event-hubs');
    const mockProducerWithFailedAdd = new mod.EventHubProducerClient(conn, 'locations-eh');
    vi.spyOn(mockProducerWithFailedAdd, 'createBatch').mockResolvedValue({
      count: 0,
      sizeInBytes: 0,
      maxSizeInBytes: 1024,
      tryAdd: vi.fn(() => false),
    } as unknown as MockEventDataBatch);

    const local = new AzureEventPublisher(mockProducerWithFailedAdd);
    await expect(local.publish({ userId: 'u', lat: 1, lon: 2 })).rejects.toThrow(BadValueError);
  });

  it('healthCheck calls producer and throws on failure', async () => {
    await expect(svc.healthCheck()).resolves.toBeUndefined();

    vi.spyOn(mockProducer, 'getEventHubProperties').mockRejectedValue(new Error('down'));

    await expect(svc.healthCheck()).rejects.toThrow(Error);
  });

  it('close closes producer', async () => {
    const closeSpy = vi.spyOn(mockProducer, 'close');
    await svc.close();
    expect(closeSpy).toHaveBeenCalledTimes(1);
  });
});
