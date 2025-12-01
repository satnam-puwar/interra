import { beforeEach, describe, expect, it } from 'vitest';
import { ServiceBusPublisher } from './service-bus-publisher';

describe('ServiceBusPublisher', () => {
  let publisher: ServiceBusPublisher;
  const mockConnectionString = 'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test';

  beforeEach(() => {
    publisher = new ServiceBusPublisher(mockConnectionString);
  });

  describe('constructor', () => {
    it('should create an instance with connection string', () => {
      expect(publisher).toBeInstanceOf(ServiceBusPublisher);
    });
  });

  describe('publishToDispatcherQueue', () => {
    it('should throw "Not implemented yet" error', async () => {
      const payload = { message: 'test' };

      await expect(publisher.publishToDispatcherQueue(payload)).rejects.toThrow('Not implemented yet');
    });

    it('should throw error for any payload type', async () => {
      const payloads = [{ type: 'notification', data: 'test' }, 'string payload', 123, null, undefined, []];

      for (const payload of payloads) {
        await expect(publisher.publishToDispatcherQueue(payload)).rejects.toThrow('Not implemented yet');
      }
    });
  });
});
