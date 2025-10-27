import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AzureEventHubLocationPublisher } from './azure-eventhub-location-publisher';
import type { LocationEvent } from '@domain/interfaces';

// Create mock functions
const mockSendBatch = vi.fn();
const mockClose = vi.fn();
const mockCreateBatch = vi.fn();
const mockGetEventHubProperties = vi.fn();

// Mock the @azure/event-hubs module
vi.mock('@azure/event-hubs', () => ({
  EventHubProducerClient: vi.fn().mockImplementation(() => ({
    createBatch: mockCreateBatch,
    sendBatch: mockSendBatch,
    close: mockClose,
    getEventHubProperties: mockGetEventHubProperties,
  })),
}));

describe('AzureEventHubLocationPublisher', () => {
  const validConnectionString =
    'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test123';
  const eventHubName = 'test-locations-eh';

  const validEvent: LocationEvent = {
    userId: '550e8400-e29b-41d4-a716-446655440000',
    lat: 45.5231,
    lon: -122.6765,
    timestamp: Date.now(),
    metadata: { deviceId: 'test-device' },
  };

  beforeEach(() => {
    vi.clearAllMocks();

    // Setup default mock behavior for successful publishing
    mockSendBatch.mockResolvedValue(undefined);
    mockCreateBatch.mockResolvedValue({
      tryAdd: vi.fn().mockReturnValue(true),
      count: 1,
    });

    // Setup default mock behavior for connection check
    mockGetEventHubProperties.mockResolvedValue({
      name: eventHubName,
      createdOn: new Date('2025-01-01'),
      partitionIds: ['0', '1', '2', '3'],
    });
  });

  describe('constructor', () => {
    it('should create publisher with connection string and event hub name', () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);
      expect(publisher).toBeDefined();
    });

    it('should use default event hub name if not provided', () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString);
      expect(publisher).toBeDefined();
    });

    it('should throw error for empty connection string', () => {
      expect(() => new AzureEventHubLocationPublisher('')).toThrow(
        'Event Hub connection string is required',
      );
    });

    it('should throw error for whitespace-only connection string', () => {
      expect(() => new AzureEventHubLocationPublisher('   ')).toThrow(
        'Event Hub connection string is required',
      );
    });
  });

  describe('setLogger', () => {
    it('should accept a logger instance', () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);
      const mockLogger = {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      };

      publisher.setLogger(mockLogger);

      // Logger should be used in subsequent operations (tested in other tests)
      expect(mockLogger).toBeDefined();
    });
  });

  describe('checkConnection', () => {
    it('should successfully verify Event Hub connection', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);

      await publisher.checkConnection();

      expect(mockGetEventHubProperties).toHaveBeenCalledTimes(1);
    });

    it('should log connection details on success', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);
      const mockLogger = {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      };
      publisher.setLogger(mockLogger);

      await publisher.checkConnection();

      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          eventHubName,
          partitionIds: ['0', '1', '2', '3'],
          createdOn: expect.any(Date),
        }),
        'Event Hub connection verified',
      );
    });

    it('should retry on retryable errors and eventually throw after all attempts fail', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);
      const mockLogger = {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      };
      publisher.setLogger(mockLogger);

      const connectionError = Object.assign(new Error('Connection refused'), { retryable: true });
      // Mock to fail all 3 attempts
      mockGetEventHubProperties.mockRejectedValue(connectionError);

      await expect(publisher.checkConnection()).rejects.toThrow(
        `Failed to connect to Event Hub '${eventHubName}' after 3 attempts: Connection refused`,
      );

      // Should have attempted 3 times (initial + 2 retries)
      expect(mockGetEventHubProperties).toHaveBeenCalledTimes(3);

      // Should have logged "Waiting before retry" messages
      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          attempt: 1,
          delayMs: 500,
        }),
        'Waiting before retry',
      );

      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          attempt: 2,
          delayMs: 1000,
        }),
        'Waiting before retry',
      );
    });

    it('should not retry on non-retryable errors', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);

      const connectionError = Object.assign(new Error('Unauthorized'), {
        code: 'EAUTH',
        retryable: false,
      });
      mockGetEventHubProperties.mockRejectedValueOnce(connectionError);

      await expect(publisher.checkConnection()).rejects.toThrow(
        `Failed to connect to Event Hub '${eventHubName}' after 1 attempts: Unauthorized`,
      );

      // Should only attempt once (no retries for non-retryable errors)
      expect(mockGetEventHubProperties).toHaveBeenCalledTimes(1);
    });

    it('should handle connection check without logger', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);

      // Should not throw even without logger
      await expect(publisher.checkConnection()).resolves.not.toThrow();
    });
  });

  describe('warmup', () => {
    it('should successfully create batch to warm up connection on first attempt', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);

      await publisher.warmup();

      expect(mockCreateBatch).toHaveBeenCalledTimes(1);
      // Should not send any batch - just create it
      expect(mockSendBatch).not.toHaveBeenCalled();
    });

    it('should log warmup success', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);
      const mockLogger = {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      };
      publisher.setLogger(mockLogger);

      await publisher.warmup();

      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          eventHubName,
        }),
        expect.stringContaining('Warming up'),
      );
      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          eventHubName,
          attempt: 1,
        }),
        expect.stringContaining('warmed up successfully'),
      );
    });

    it('should retry warmup on failure', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);

      // Fail first 2 attempts, succeed on 3rd
      mockCreateBatch
        .mockRejectedValueOnce(new Error('Network error'))
        .mockRejectedValueOnce(new Error('Timeout'))
        .mockResolvedValueOnce({
          tryAdd: vi.fn().mockReturnValue(true),
          count: 1,
        });

      await publisher.warmup();

      expect(mockCreateBatch).toHaveBeenCalledTimes(3);
    });

    it('should throw error after all warmup retry attempts fail', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);

      // Fail all attempts
      mockCreateBatch.mockRejectedValue(new Error('Persistent failure'));

      await expect(publisher.warmup()).rejects.toThrow(
        /Failed to warm up Event Hub connection after 3 attempts/,
      );

      expect(mockCreateBatch).toHaveBeenCalledTimes(3);
    });

    it('should handle warmup without logger', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);

      // Should not throw even without logger
      await expect(publisher.warmup()).resolves.not.toThrow();
    });
  });

  describe('publishLocationUpdate', () => {
    it('should successfully publish event on first attempt', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);

      await publisher.publishLocationUpdate(validEvent);

      expect(mockSendBatch).toHaveBeenCalledTimes(1);
      const [[events, options]] = mockSendBatch.mock.calls;
      expect(events).toHaveLength(1);
      expect(events[0].body.userId).toBe(validEvent.userId);
      expect(options.partitionKey).toBe(validEvent.userId);
    });

    it('should enrich event metadata with timestampSource', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);

      await publisher.publishLocationUpdate(validEvent);

      const [[events]] = mockSendBatch.mock.calls;
      expect(events[0].body.metadata).toHaveProperty('timestampSource');
      expect(events[0].body.metadata.timestampSource).toMatch(/^(client|server)$/);
    });

    it('should use userId as partition key for event ordering', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);

      await publisher.publishLocationUpdate(validEvent);

      const [[, options]] = mockSendBatch.mock.calls;
      expect(options.partitionKey).toBe(validEvent.userId);
    });

    it('should log success message when event is published', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);
      const mockLogger = {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      };
      publisher.setLogger(mockLogger);

      await publisher.publishLocationUpdate(validEvent);

      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          eventHubName,
          userIdPrefix: validEvent.userId.slice(0, 8),
          timestampSource: expect.stringMatching(/^(client|server)$/),
        }),
        expect.stringContaining('Location event published'),
      );
    });

    it('should retry on failure with exponential backoff', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);

      // Fail first 2 attempts, succeed on 3rd
      mockSendBatch
        .mockRejectedValueOnce(new Error('Network error'))
        .mockRejectedValueOnce(new Error('Timeout'))
        .mockResolvedValueOnce(undefined);

      const startTime = Date.now();
      await publisher.publishLocationUpdate(validEvent);
      const duration = Date.now() - startTime;

      // Should have tried 3 times
      expect(mockSendBatch).toHaveBeenCalledTimes(3);

      // Should have delays: 500ms + 1000ms = 1500ms (approximately)
      expect(duration).toBeGreaterThanOrEqual(1400); // Allow some timing variance
    });

    it('should log retry attempts with error details', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);
      const mockLogger = {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      };
      publisher.setLogger(mockLogger);

      mockSendBatch
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce(undefined);

      await publisher.publishLocationUpdate(validEvent);

      // Should log error on first attempt
      expect(mockLogger.error).toHaveBeenCalledWith(
        expect.objectContaining({
          attempt: 1,
          maxAttempts: 3,
          message: 'Network error',
          code: undefined,
          retryable: true,
          eventHubName,
        }),
        expect.stringContaining('retrying'),
      );

      // Should log retry delay
      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          attempt: 1,
          delayMs: 500,
        }),
        expect.stringContaining('Waiting before retry'),
      );
    });

    it('should throw error after all retry attempts fail', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);

      // Fail all attempts
      mockSendBatch.mockRejectedValue(new Error('Persistent failure'));

      await expect(publisher.publishLocationUpdate(validEvent)).rejects.toThrow(
        'Failed to publish location update to Event Hub: Persistent failure',
      );

      // Should have attempted 3 times (1 initial + 2 retries)
      expect(mockSendBatch).toHaveBeenCalledTimes(3);
    }, 10000);

    it('should log final error when all retries exhausted', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);
      const mockLogger = {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      };
      publisher.setLogger(mockLogger);

      mockSendBatch.mockRejectedValue(new Error('Persistent failure'));

      await expect(publisher.publishLocationUpdate(validEvent)).rejects.toThrow();

      // Should log final failure - check last call (3rd attempt)
      expect(mockLogger.error).toHaveBeenCalledTimes(3);
      expect(mockLogger.error).toHaveBeenLastCalledWith(
        expect.objectContaining({
          attempt: 3,
          maxAttempts: 3,
          message: 'Persistent failure',
          code: undefined,
          retryable: true,
          eventHubName,
        }),
        expect.stringContaining('giving up'),
      );
    }, 10000);

    it('should throw error if send fails with MessageTooLargeError', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);

      const error = new Error('Message size exceeds limit') as Error & { code?: string };
      error.code = 'MessageTooLargeError';
      mockSendBatch.mockRejectedValue(error);

      await expect(publisher.publishLocationUpdate(validEvent)).rejects.toThrow(
        'Failed to publish location update to Event Hub',
      );
    }, 10000);

    it('should preserve existing metadata when enriching with timestampSource', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);

      const eventWithMetadata: LocationEvent = {
        ...validEvent,
        metadata: {
          deviceId: 'device-123',
          appVersion: '2.0.0',
          platform: 'iOS',
        },
      };

      await publisher.publishLocationUpdate(eventWithMetadata);

      // Check sendBatch was called with enriched metadata
      const [[events, options]] = mockSendBatch.mock.calls;
      expect(events[0].body.metadata).toEqual(
        expect.objectContaining({
          deviceId: 'device-123',
          appVersion: '2.0.0',
          platform: 'iOS',
          timestampSource: expect.stringMatching(/^(client|server)$/),
        }),
      );
      expect(options.partitionKey).toBe(validEvent.userId);
    }, 10000);

    it('should handle events without metadata', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);

      const eventWithoutMetadata: LocationEvent = {
        userId: validEvent.userId,
        lat: validEvent.lat,
        lon: validEvent.lon,
        timestamp: validEvent.timestamp,
      };

      await publisher.publishLocationUpdate(eventWithoutMetadata);

      expect(mockSendBatch).toHaveBeenCalledTimes(1);
    }, 10000);
  });

  describe('close', () => {
    it('should close the Event Hub producer client', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);

      await publisher.close();

      expect(mockClose).toHaveBeenCalledTimes(1);
    });

    it('should log closure when logger is set', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);
      const mockLogger = {
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
      };
      publisher.setLogger(mockLogger);

      await publisher.close();

      expect(mockLogger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          eventHubName,
        }),
        expect.stringContaining('Closing Event Hub producer'),
      );
    });
  });

  describe('timestampSource determination', () => {
    it('should use existing timestampSource from metadata if present', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);

      const eventWithTimestampSource: LocationEvent = {
        ...validEvent,
        metadata: {
          ...validEvent.metadata,
          timestampSource: 'server',
        },
      };

      await publisher.publishLocationUpdate(eventWithTimestampSource);

      const [[events]] = mockSendBatch.mock.calls;
      expect(events[0].body.metadata.timestampSource).toBe('server');
    }, 10000);

    it('should default to client when timestampSource not in metadata', async () => {
      const publisher = new AzureEventHubLocationPublisher(validConnectionString, eventHubName);

      await publisher.publishLocationUpdate(validEvent);

      const [[events]] = mockSendBatch.mock.calls;
      expect(events[0].body.metadata.timestampSource).toBe('client');
    }, 10000);
  });
});
