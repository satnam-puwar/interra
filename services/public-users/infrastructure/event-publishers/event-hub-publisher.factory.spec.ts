import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createEventHubPublisher } from './event-hub-publisher.factory';
import { ConfigurationError } from '@intterra/errors';

// Mock the AzureEventHubLocationPublisher
vi.mock('./azure-eventhub-location-publisher', () => {
  const mockProducer = {
    getEventHubProperties: vi.fn(),
    createBatch: vi.fn(),
    sendBatch: vi.fn(),
    close: vi.fn(),
  };

  return {
    AzureEventHubLocationPublisher: vi.fn().mockImplementation(() => ({
      setLogger: vi.fn(),
      getProducer: vi.fn(() => mockProducer),
      publish: vi.fn(),
      close: vi.fn(),
    })),
    __mockProducer: mockProducer, // Export for test access
  };
});

describe('createEventHubPublisher', () => {
  const originalEnv = process.env;
  let mockLogger: {
    info: ReturnType<typeof vi.fn>;
    warn: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };

    mockLogger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };

    // Setup default successful mocks
    // eslint-disable-next-line @typescript-eslint/naming-convention
    const { AzureEventHubLocationPublisher } = await import('./azure-eventhub-location-publisher');
    const mockInstance = new AzureEventHubLocationPublisher('mock-conn-string', 'mock-hub');
    const mockProducer = mockInstance.getProducer();

    (mockProducer.getEventHubProperties as any).mockResolvedValue({
      partitionIds: ['0', '1', '2', '3'],
      createdOn: new Date(),
    });

    (mockProducer.createBatch as any).mockResolvedValue({
      tryAdd: vi.fn().mockReturnValue(true),
      count: 0,
    });
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('configuration validation', () => {
    it('should throw ConfigurationError when EH_CONN is not set', async () => {
      delete process.env.EH_CONN;

      await expect(createEventHubPublisher(mockLogger)).rejects.toThrow(ConfigurationError);
      await expect(createEventHubPublisher(mockLogger)).rejects.toThrow('EH_CONN must be set');
    });

    it('should throw ConfigurationError when EH_CONN is null', async () => {
      process.env.EH_CONN = undefined;

      await expect(createEventHubPublisher(mockLogger)).rejects.toThrow(ConfigurationError);
    });

    it('should use default Event Hub name when EH_LOCATIONS is not set', async () => {
      process.env.EH_CONN = 'valid-connection-string';
      delete process.env.EH_LOCATIONS;

      await createEventHubPublisher(mockLogger);

      // Should log with default event hub name
      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.objectContaining({ eventHubName: 'locations-eh' }),
        expect.stringContaining('Initializing'),
      );
    });

    it('should use custom Event Hub name from EH_LOCATIONS', async () => {
      process.env.EH_CONN = 'valid-connection-string';
      process.env.EH_LOCATIONS = 'custom-locations-hub';

      await createEventHubPublisher(mockLogger);

      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.objectContaining({ eventHubName: 'custom-locations-hub' }),
        expect.stringContaining('Initializing'),
      );
    });
  });

  describe('successful initialization', () => {
    beforeEach(() => {
      process.env.EH_CONN =
        'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test';
      process.env.EH_LOCATIONS = 'test-locations-eh';
    });

    it('should successfully create and initialize publisher', async () => {
      const publisher = await createEventHubPublisher(mockLogger);

      expect(publisher).toBeDefined();
      expect(publisher.publish).toBeDefined();
      expect(publisher.close).toBeDefined();
    });

    it('should set logger on publisher when provided', async () => {
      await createEventHubPublisher(mockLogger);

      // eslint-disable-next-line @typescript-eslint/naming-convention
      const { AzureEventHubLocationPublisher } = await import(
        './azure-eventhub-location-publisher'
      );
      const lastCallIndex = (AzureEventHubLocationPublisher as any).mock.results.length - 1;
      const publisherInstance = (AzureEventHubLocationPublisher as any).mock.results[lastCallIndex]
        .value;
      expect(publisherInstance.setLogger).toHaveBeenCalledWith(mockLogger);
    });

    it('should not set logger when not provided', async () => {
      await createEventHubPublisher();

      // eslint-disable-next-line @typescript-eslint/naming-convention
      const { AzureEventHubLocationPublisher } = await import(
        './azure-eventhub-location-publisher'
      );
      const lastCallIndex = (AzureEventHubLocationPublisher as any).mock.results.length - 1;
      const publisherInstance = (AzureEventHubLocationPublisher as any).mock.results[lastCallIndex]
        .value;
      expect(publisherInstance.setLogger).not.toHaveBeenCalled();
    });

    it('should verify connection during initialization', async () => {
      // eslint-disable-next-line @typescript-eslint/naming-convention
      const { AzureEventHubLocationPublisher } = await import(
        './azure-eventhub-location-publisher'
      );

      await createEventHubPublisher(mockLogger);

      const publisherInstance = (AzureEventHubLocationPublisher as any).mock.results[0].value;
      const producer = publisherInstance.getProducer();

      expect(producer.getEventHubProperties).toHaveBeenCalled();
      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.objectContaining({ eventHubName: 'test-locations-eh' }),
        'Verifying Event Hub connection...',
      );
      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.objectContaining({ eventHubName: 'test-locations-eh' }),
        'Event Hub connection verified',
      );
    });

    it('should warm up connection during initialization', async () => {
      // eslint-disable-next-line @typescript-eslint/naming-convention
      const { AzureEventHubLocationPublisher } = await import(
        './azure-eventhub-location-publisher'
      );

      await createEventHubPublisher(mockLogger);

      const publisherInstance = (AzureEventHubLocationPublisher as any).mock.results[0].value;
      const producer = publisherInstance.getProducer();

      expect(producer.createBatch).toHaveBeenCalled();
      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.objectContaining({ eventHubName: 'test-locations-eh' }),
        'Warming up Event Hub connection...',
      );
      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.objectContaining({ eventHubName: 'test-locations-eh' }),
        'Event Hub connection ready',
      );
    });

    it('should log all initialization steps', async () => {
      await createEventHubPublisher(mockLogger);

      const logMessages = mockLogger.info.mock.calls.map(call => call[1]);

      expect(logMessages).toContain('Initializing Event Hub publisher...');
      expect(logMessages).toContain('Verifying Event Hub connection...');
      expect(logMessages).toContain('Event Hub connection verified');
      expect(logMessages).toContain('Warming up Event Hub connection...');
      expect(logMessages).toContain('Event Hub connection ready');
    });
  });

  describe('connection check failures', () => {
    beforeEach(() => {
      process.env.EH_CONN = 'valid-connection-string';
      process.env.EH_LOCATIONS = 'test-locations-eh';
    });

    it('should retry connection check on retryable errors', async () => {
      // eslint-disable-next-line @typescript-eslint/naming-convention
      const { AzureEventHubLocationPublisher } = await import(
        './azure-eventhub-location-publisher'
      );

      const retryableError = Object.assign(new Error('Network error'), { retryable: true });
      const mockInstance = new AzureEventHubLocationPublisher('mock', 'mock');
      const producer = mockInstance.getProducer();

      // Fail first 2 attempts, succeed on 3rd
      (producer.getEventHubProperties as any)
        .mockRejectedValueOnce(retryableError)
        .mockRejectedValueOnce(retryableError)
        .mockResolvedValueOnce({
          partitionIds: ['0', '1'],
          createdOn: new Date(),
        });

      await createEventHubPublisher(mockLogger);

      expect(producer.getEventHubProperties).toHaveBeenCalledTimes(3);
      expect(mockLogger.error).toHaveBeenCalledTimes(2); // Only log first 2 failures
    });

    it('should throw after all connection check attempts fail', async () => {
      // eslint-disable-next-line @typescript-eslint/naming-convention
      const { AzureEventHubLocationPublisher } = await import(
        './azure-eventhub-location-publisher'
      );

      const retryableError = Object.assign(new Error('Persistent network error'), {
        retryable: true,
      });
      const mockInstance = new AzureEventHubLocationPublisher('mock', 'mock');
      const producer = mockInstance.getProducer();

      (producer.getEventHubProperties as any).mockRejectedValue(retryableError);

      await expect(createEventHubPublisher(mockLogger)).rejects.toThrow(
        /Failed to connect to Event Hub 'test-locations-eh' after 3 attempts/,
      );

      expect(producer.getEventHubProperties).toHaveBeenCalledTimes(3);
    });

    it('should close publisher if connection check fails', async () => {
      // eslint-disable-next-line @typescript-eslint/naming-convention
      const { AzureEventHubLocationPublisher } = await import(
        './azure-eventhub-location-publisher'
      );

      const nonRetryableError = Object.assign(new Error('Unauthorized'), {
        code: 'EAUTH',
        retryable: false,
      });

      // Setup a fresh mock for this test - clear previous calls
      vi.clearAllMocks();

      // Create a new mock instance to track
      const mockInstance = new AzureEventHubLocationPublisher('mock', 'mock');
      const producer = mockInstance.getProducer();

      (producer.getEventHubProperties as any).mockRejectedValue(nonRetryableError);

      await expect(createEventHubPublisher(mockLogger)).rejects.toThrow(/Unauthorized/);

      // Verify close() was called on the most recent instance created by the factory
      const constructorCalls = (AzureEventHubLocationPublisher as any).mock.calls;
      expect(constructorCalls.length).toBeGreaterThan(0);

      // Get the last created instance (the one from createEventHubPublisher)
      const lastCreatedInstance = (AzureEventHubLocationPublisher as any).mock.results[
        constructorCalls.length - 1
      ].value;
      expect(lastCreatedInstance.close).toHaveBeenCalledOnce();

      expect(mockLogger.error).toHaveBeenCalledWith(
        { eventHubName: 'test-locations-eh' },
        'Event Hub initialization failed, closing publisher',
      );
    });

    it('should not retry on non-retryable errors', async () => {
      // eslint-disable-next-line @typescript-eslint/naming-convention
      const { AzureEventHubLocationPublisher } = await import(
        './azure-eventhub-location-publisher'
      );

      const nonRetryableError = Object.assign(new Error('Unauthorized'), {
        code: 'EAUTH',
        retryable: false,
      });
      const mockInstance = new AzureEventHubLocationPublisher('mock', 'mock');
      const producer = mockInstance.getProducer();

      (producer.getEventHubProperties as any).mockRejectedValue(nonRetryableError);

      await expect(createEventHubPublisher(mockLogger)).rejects.toThrow(
        /Failed to connect to Event Hub 'test-locations-eh' after 1 attempts/,
      );

      expect(producer.getEventHubProperties).toHaveBeenCalledTimes(1);
    });
  });

  describe('warmup failures', () => {
    beforeEach(() => {
      process.env.EH_CONN = 'valid-connection-string';
      process.env.EH_LOCATIONS = 'test-locations-eh';
    });

    it('should retry warmup on retryable errors', async () => {
      // eslint-disable-next-line @typescript-eslint/naming-convention
      const { AzureEventHubLocationPublisher } = await import(
        './azure-eventhub-location-publisher'
      );

      const retryableError = Object.assign(new Error('Timeout'), { retryable: true });
      const mockInstance = new AzureEventHubLocationPublisher('mock', 'mock');
      const producer = mockInstance.getProducer();

      // Connection check succeeds
      (producer.getEventHubProperties as any).mockResolvedValue({
        partitionIds: ['0', '1'],
        createdOn: new Date(),
      });

      // Warmup fails first 2 attempts, succeeds on 3rd
      (producer.createBatch as any)
        .mockRejectedValueOnce(retryableError)
        .mockRejectedValueOnce(retryableError)
        .mockResolvedValueOnce({
          tryAdd: vi.fn().mockReturnValue(true),
          count: 0,
        });

      await createEventHubPublisher(mockLogger);

      expect(producer.createBatch).toHaveBeenCalledTimes(3);
    });

    it('should throw after all warmup attempts fail', async () => {
      // eslint-disable-next-line @typescript-eslint/naming-convention
      const { AzureEventHubLocationPublisher } = await import(
        './azure-eventhub-location-publisher'
      );

      const retryableError = Object.assign(new Error('Persistent timeout'), { retryable: true });
      const mockInstance = new AzureEventHubLocationPublisher('mock', 'mock');
      const producer = mockInstance.getProducer();

      (producer.getEventHubProperties as any).mockResolvedValue({
        partitionIds: ['0', '1'],
        createdOn: new Date(),
      });

      (producer.createBatch as any).mockRejectedValue(retryableError);

      await expect(createEventHubPublisher(mockLogger)).rejects.toThrow(
        /Failed to warm up Event Hub connection after 3 attempts/,
      );

      expect(producer.createBatch).toHaveBeenCalledTimes(3);
    });

    it('should handle warmup timeout gracefully', async () => {
      // eslint-disable-next-line @typescript-eslint/naming-convention
      const { AzureEventHubLocationPublisher } = await import(
        './azure-eventhub-location-publisher'
      );

      const mockInstance = new AzureEventHubLocationPublisher('mock', 'mock');
      const producer = mockInstance.getProducer();

      (producer.getEventHubProperties as any).mockResolvedValue({
        partitionIds: ['0', '1'],
        createdOn: new Date(),
      });

      // Mock createBatch to hang indefinitely
      (producer.createBatch as any).mockImplementation(
        // eslint-disable-next-line @typescript-eslint/no-empty-function
        async () => new Promise(() => {}), // Never resolves
      );

      // Should timeout but not throw
      const publisher = await createEventHubPublisher(mockLogger);

      expect(publisher).toBeDefined();
      expect(mockLogger.warn).toHaveBeenCalledWith(
        expect.objectContaining({
          eventHubName: 'test-locations-eh',
          timeoutMs: 10000,
        }),
        'Event Hub warmup timed out - service will start with cold connection',
      );
    }, 15000); // Extend test timeout to 15s
  });

  describe('initialization without logger', () => {
    beforeEach(() => {
      process.env.EH_CONN = 'valid-connection-string';
      process.env.EH_LOCATIONS = 'test-locations-eh';
    });

    it('should successfully initialize without logger', async () => {
      const publisher = await createEventHubPublisher();

      expect(publisher).toBeDefined();
      expect(publisher.publish).toBeDefined();
    });

    it('should handle connection check without logger', async () => {
      await expect(createEventHubPublisher()).resolves.not.toThrow();
    });

    it('should handle warmup without logger', async () => {
      await expect(createEventHubPublisher()).resolves.not.toThrow();
    });
  });
});
