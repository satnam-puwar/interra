import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BadValueError, ExternalServiceError } from '@intterra/errors';
import { AzureEventPublisher } from '@infrastructure/services/event-hub.service.azure';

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

describe('AzureEventPublisher', () => {
  const conn = 'Endpoint=sb://test/;SharedAccessKeyName=x;SharedAccessKey=y;EntityPath=z';
  let svc: AzureEventPublisher<unknown>;

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    svc = new AzureEventPublisher(conn, 'locations-eh');
  });

  it('publishes a location', async () => {
    await expect(svc.publish({ userId: 'u', lat: 1, lon: 2 })).resolves.toBeUndefined();
  });

  it('throws when location cannot be added to batch', async () => {
    const mod = await import('@azure/event-hubs');
    vi.spyOn((mod as any).EventHubProducerClient.prototype, 'createBatch').mockResolvedValue({
      count: 0,
      sizeInBytes: 0,
      maxSizeInBytes: 1024,
      tryAdd: vi.fn(() => false),
    });

    const local = new AzureEventPublisher(conn, 'locations-eh');
    await expect(local.publish({ userId: 'u', lat: 1, lon: 2 })).rejects.toThrow(BadValueError);
  });

  it('healthCheck calls producer and throws on failure', async () => {
    await expect(svc.healthCheck()).resolves.toBeUndefined();

    const mod = await import('@azure/event-hubs');
    vi.spyOn(
      (mod as any).EventHubProducerClient.prototype,
      'getEventHubProperties',
    ).mockRejectedValue(new Error('down'));

    await expect(svc.healthCheck()).rejects.toThrow(ExternalServiceError);
  });

  it('close closes producer', async () => {
    const mod = await import('@azure/event-hubs');
    const closeSpy = vi.spyOn((mod as any).EventHubProducerClient.prototype, 'close');
    await svc.close();
    expect(closeSpy).toHaveBeenCalledTimes(1);
  });
});
