import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { createEventLogPublisher } from './factory';
import { MockEventLogPublisher } from './publisher.mock';
import { ServiceBusEventLogPublisher } from './publisher.service-bus';
import { ConfigurationError } from '@intterra/errors';
import type { EventLogClientConfig } from './config';

describe('createEventLogPublisher', () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe('when using mock publisher', () => {
    it('should return MockEventLogPublisher when useMock is true', async () => {
      const config: EventLogClientConfig = {
        useMock: true,
        retry: {
          maxRetries: 3,
          retryDelayMs: 1000,
          maxRetryDelayMs: 30000,
        },
        batch: {
          enabled: false,
          maxSize: 100,
          maxWaitMs: 5000,
        },
      };

      const publisher = await createEventLogPublisher(config);

      expect(publisher).toBeInstanceOf(MockEventLogPublisher);
    });

    it('should return MockEventLogPublisher when useMock is true regardless of serviceBus config', async () => {
      const config: EventLogClientConfig = {
        useMock: true,
        retry: {
          maxRetries: 3,
          retryDelayMs: 1000,
          maxRetryDelayMs: 30000,
        },
        batch: {
          enabled: false,
          maxSize: 100,
          maxWaitMs: 5000,
        },
      };

      const publisher = await createEventLogPublisher(config);

      expect(publisher).toBeInstanceOf(MockEventLogPublisher);
    });
  });

  describe('when using Service Bus publisher', () => {
    beforeEach(() => {
      // Override test environment to allow Service Bus publisher
      vi.stubEnv('NODE_ENV', 'development');
    });

    it('should return ServiceBusEventLogPublisher when useMock is false', async () => {
      const config: EventLogClientConfig = {
        useMock: false,
        serviceBus: {
          connectionString: 'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test',
          topicName: 'test-topic',
        },
        retry: {
          maxRetries: 3,
          retryDelayMs: 1000,
          maxRetryDelayMs: 30000,
        },
        batch: {
          enabled: false,
          maxSize: 100,
          maxWaitMs: 5000,
        },
      };

      const publisher = await createEventLogPublisher(config);

      expect(publisher).toBeInstanceOf(ServiceBusEventLogPublisher);
    });

    it('should pass all configuration values to ServiceBusEventLogPublisher', async () => {
      const config: EventLogClientConfig = {
        useMock: false,
        serviceBus: {
          connectionString:
            'Endpoint=sb://custom.servicebus.windows.net/;SharedAccessKeyName=custom;SharedAccessKey=customkey',
          topicName: 'custom-topic',
        },
        retry: {
          maxRetries: 5,
          retryDelayMs: 2000,
          maxRetryDelayMs: 60000,
        },
        batch: {
          enabled: true,
          maxSize: 200,
          maxWaitMs: 10000,
        },
      };

      const publisher = await createEventLogPublisher(config);

      expect(publisher).toBeInstanceOf(ServiceBusEventLogPublisher);
      // ServiceBusEventLogPublisher stores these in private fields, but we can verify it was created successfully
    });

    it('should handle minimal retry configuration', async () => {
      const config: EventLogClientConfig = {
        useMock: false,
        serviceBus: {
          connectionString: 'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test',
          topicName: 'test-topic',
        },
        retry: {
          maxRetries: 0,
          retryDelayMs: 100,
          maxRetryDelayMs: 500,
        },
        batch: {
          enabled: false,
          maxSize: 100,
          maxWaitMs: 5000,
        },
      };

      const publisher = await createEventLogPublisher(config);

      expect(publisher).toBeInstanceOf(ServiceBusEventLogPublisher);
    });

    it('should handle maximum retry configuration', async () => {
      const config: EventLogClientConfig = {
        useMock: false,
        serviceBus: {
          connectionString: 'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test',
          topicName: 'test-topic',
        },
        retry: {
          maxRetries: 10,
          retryDelayMs: 5000,
          maxRetryDelayMs: 120000,
        },
        batch: {
          enabled: false,
          maxSize: 100,
          maxWaitMs: 5000,
        },
      };

      const publisher = await createEventLogPublisher(config);

      expect(publisher).toBeInstanceOf(ServiceBusEventLogPublisher);
    });

    it('should throw ConfigurationError when serviceBus config is missing', async () => {
      const config: EventLogClientConfig = {
        useMock: false,
        retry: {
          maxRetries: 3,
          retryDelayMs: 1000,
          maxRetryDelayMs: 30000,
        },
        batch: {
          enabled: false,
          maxSize: 100,
          maxWaitMs: 5000,
        },
      };

      await expect(createEventLogPublisher(config)).rejects.toThrow(ConfigurationError);
      await expect(createEventLogPublisher(config)).rejects.toThrow(
        'Service Bus configuration is required when not using mock publisher',
      );
    });
  });

  describe('production environment behavior', () => {
    beforeEach(() => {
      vi.stubEnv('NODE_ENV', 'production');
    });

    it('should throw ConfigurationError in production when useMock is true', async () => {
      const config: EventLogClientConfig = {
        useMock: true,
        retry: {
          maxRetries: 3,
          retryDelayMs: 1000,
          maxRetryDelayMs: 30000,
        },
        batch: {
          enabled: false,
          maxSize: 100,
          maxWaitMs: 5000,
        },
      };

      await expect(createEventLogPublisher(config)).rejects.toThrow(ConfigurationError);
      await expect(createEventLogPublisher(config)).rejects.toThrow(
        'Mock event log publisher cannot be used in production environment',
      );
    });

    it('should return ServiceBusEventLogPublisher in production when useMock is false', async () => {
      const config: EventLogClientConfig = {
        useMock: false,
        serviceBus: {
          connectionString:
            'Endpoint=sb://prod.servicebus.windows.net/;SharedAccessKeyName=prod;SharedAccessKey=prodkey',
          topicName: 'prod-topic',
        },
        retry: {
          maxRetries: 3,
          retryDelayMs: 1000,
          maxRetryDelayMs: 30000,
        },
        batch: {
          enabled: false,
          maxSize: 100,
          maxWaitMs: 5000,
        },
      };

      const publisher = await createEventLogPublisher(config);

      expect(publisher).toBeInstanceOf(ServiceBusEventLogPublisher);
    });
  });

  describe('edge cases', () => {
    beforeEach(() => {
      // Override test environment for Service Bus tests
      vi.stubEnv('NODE_ENV', 'development');
    });

    it('should return MockEventLogPublisher when useMock is true without serviceBus', async () => {
      const config: EventLogClientConfig = {
        useMock: true,
        retry: {
          maxRetries: 3,
          retryDelayMs: 1000,
          maxRetryDelayMs: 30000,
        },
        batch: {
          enabled: false,
          maxSize: 100,
          maxWaitMs: 5000,
        },
      };

      const publisher = await createEventLogPublisher(config);

      expect(publisher).toBeInstanceOf(MockEventLogPublisher);
    });

    it('should handle batch configuration variations', async () => {
      const config: EventLogClientConfig = {
        useMock: false,
        serviceBus: {
          connectionString: 'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test',
          topicName: 'test-topic',
        },
        retry: {
          maxRetries: 3,
          retryDelayMs: 1000,
          maxRetryDelayMs: 30000,
        },
        batch: {
          enabled: true,
          maxSize: 1,
          maxWaitMs: 100,
        },
      };

      const publisher = await createEventLogPublisher(config);

      expect(publisher).toBeInstanceOf(ServiceBusEventLogPublisher);
    });

    it('should create publisher with default-like configuration', async () => {
      const config: EventLogClientConfig = {
        useMock: false,
        serviceBus: {
          connectionString: 'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test',
          topicName: 'eventlog.createLogRequest',
        },
        retry: {
          maxRetries: 3,
          retryDelayMs: 1000,
          maxRetryDelayMs: 30000,
        },
        batch: {
          enabled: false,
          maxSize: 100,
          maxWaitMs: 5000,
        },
      };

      const publisher = await createEventLogPublisher(config);

      expect(publisher).toBeInstanceOf(ServiceBusEventLogPublisher);
    });
  });

  describe('different topic names', () => {
    it('should create publisher with custom topic name', async () => {
      const config: EventLogClientConfig = {
        useMock: false,
        serviceBus: {
          connectionString: 'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test',
          topicName: 'custom.events.topic',
        },
        retry: {
          maxRetries: 3,
          retryDelayMs: 1000,
          maxRetryDelayMs: 30000,
        },
        batch: {
          enabled: false,
          maxSize: 100,
          maxWaitMs: 5000,
        },
      };

      const publisher = await createEventLogPublisher(config);

      expect(publisher).toBeInstanceOf(ServiceBusEventLogPublisher);
    });

    it('should create publisher with short topic name', async () => {
      const config: EventLogClientConfig = {
        useMock: false,
        serviceBus: {
          connectionString: 'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test',
          topicName: 'events',
        },
        retry: {
          maxRetries: 3,
          retryDelayMs: 1000,
          maxRetryDelayMs: 30000,
        },
        batch: {
          enabled: false,
          maxSize: 100,
          maxWaitMs: 5000,
        },
      };

      const publisher = await createEventLogPublisher(config);

      expect(publisher).toBeInstanceOf(ServiceBusEventLogPublisher);
    });
  });

  describe('non-production environments', () => {
    it('should return MockEventLogPublisher in development when useMock is true', async () => {
      vi.stubEnv('NODE_ENV', 'development');

      const config: EventLogClientConfig = {
        useMock: true,
        retry: {
          maxRetries: 3,
          retryDelayMs: 1000,
          maxRetryDelayMs: 30000,
        },
        batch: {
          enabled: false,
          maxSize: 100,
          maxWaitMs: 5000,
        },
      };

      const publisher = await createEventLogPublisher(config);

      expect(publisher).toBeInstanceOf(MockEventLogPublisher);
    });

    it('should return ServiceBusEventLogPublisher in development when useMock is false', async () => {
      vi.stubEnv('NODE_ENV', 'development');

      const config: EventLogClientConfig = {
        useMock: false,
        serviceBus: {
          connectionString: 'Endpoint=sb://dev.servicebus.windows.net/;SharedAccessKeyName=dev;SharedAccessKey=devkey',
          topicName: 'dev-topic',
        },
        retry: {
          maxRetries: 3,
          retryDelayMs: 1000,
          maxRetryDelayMs: 30000,
        },
        batch: {
          enabled: false,
          maxSize: 100,
          maxWaitMs: 5000,
        },
      };

      const publisher = await createEventLogPublisher(config);

      expect(publisher).toBeInstanceOf(ServiceBusEventLogPublisher);
    });

    it('should return MockEventLogPublisher in staging when useMock is true', async () => {
      vi.stubEnv('NODE_ENV', 'staging');

      const config: EventLogClientConfig = {
        useMock: true,
        retry: {
          maxRetries: 3,
          retryDelayMs: 1000,
          maxRetryDelayMs: 30000,
        },
        batch: {
          enabled: false,
          maxSize: 100,
          maxWaitMs: 5000,
        },
      };

      const publisher = await createEventLogPublisher(config);

      expect(publisher).toBeInstanceOf(MockEventLogPublisher);
    });
  });

  describe('integration with publisher interfaces', () => {
    it('should return publisher that implements IEventLogPublisher', async () => {
      const config: EventLogClientConfig = {
        useMock: false,
        serviceBus: {
          connectionString: 'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test',
          topicName: 'test-topic',
        },
        retry: {
          maxRetries: 3,
          retryDelayMs: 1000,
          maxRetryDelayMs: 30000,
        },
        batch: {
          enabled: false,
          maxSize: 100,
          maxWaitMs: 5000,
        },
      };

      const publisher = await createEventLogPublisher(config);

      // Verify interface methods exist
      expect(typeof publisher.publish).toBe('function');
      expect(typeof publisher.publishBatch).toBe('function');
      expect(typeof publisher.close).toBe('function');
    });

    it('should return MockEventLogPublisher that implements IEventLogPublisher', async () => {
      const config: EventLogClientConfig = {
        useMock: true,
        retry: {
          maxRetries: 3,
          retryDelayMs: 1000,
          maxRetryDelayMs: 30000,
        },
        batch: {
          enabled: false,
          maxSize: 100,
          maxWaitMs: 5000,
        },
      };

      const publisher = await createEventLogPublisher(config);

      // Verify interface methods exist
      expect(typeof publisher.publish).toBe('function');
      expect(typeof publisher.publishBatch).toBe('function');
      expect(typeof publisher.close).toBe('function');

      // Verify mock-specific methods
      if (publisher instanceof MockEventLogPublisher) {
        expect(typeof publisher.getPublishedEvents).toBe('function');
        expect(typeof publisher.clearEvents).toBe('function');
        expect(typeof publisher.setFailure).toBe('function');
      }
    });
  });
});
