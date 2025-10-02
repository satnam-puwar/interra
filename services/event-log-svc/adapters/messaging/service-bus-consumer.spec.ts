/* eslint-disable @typescript-eslint/naming-convention */
import { describe, it, beforeEach, afterEach, expect, vi } from 'vitest';
import { ServiceBusConsumer, type ServiceBusConsumerConfig } from './service-bus-consumer';
import type { CreateLogMessageHandler } from './handlers/create-log.handler';
import type { IEventLogProcessingRepository } from '../../domain/repositories/event-log-processing.repo';
import type { SystemUserConfig } from '../../config/environment';
import type { Logger } from 'pino';

// Mock Azure Service Bus with async-aware implementations
vi.mock('@azure/service-bus', () => {
  const createMockReceiver = (): any => ({
    subscribe: vi.fn().mockResolvedValue(undefined),
    completeMessage: vi.fn().mockResolvedValue(undefined),
    abandonMessage: vi.fn().mockResolvedValue(undefined),
    peekMessages: vi.fn().mockResolvedValue([]), // Mock the connection test
    close: vi.fn().mockResolvedValue(undefined),
  });

  const createMockAdminClient = (): any => ({
    topicExists: vi.fn().mockResolvedValue(true),
    subscriptionExists: vi.fn().mockResolvedValue(true),
    createTopic: vi.fn().mockResolvedValue(undefined),
    createSubscription: vi.fn().mockResolvedValue(undefined),
  });

  const createMockClient = (): any => ({
    createReceiver: vi.fn(() => createMockReceiver()),
    close: vi.fn().mockResolvedValue(undefined),
  });

  return {
    ServiceBusClient: vi.fn(() => createMockClient()),
    ServiceBusAdministrationClient: vi.fn(() => createMockAdminClient()),
  };
});

describe('ServiceBusConsumer', () => {
  let consumer: ServiceBusConsumer;
  let mockMessageHandler: CreateLogMessageHandler;
  let mockProcessingRepository: IEventLogProcessingRepository;
  let mockSystemUserConfig: SystemUserConfig;
  let mockLogger: Logger;
  let config: ServiceBusConsumerConfig;

  beforeEach(() => {
    // Reset all mocks
    vi.clearAllMocks();

    mockMessageHandler = {
      handle: vi.fn().mockResolvedValue(undefined),
    } as unknown as CreateLogMessageHandler;

    mockProcessingRepository = {
      create: vi.fn().mockResolvedValue({
        id: 'processing-record-id',
        retryCount: 0,
      }),
      update: vi.fn().mockResolvedValue({}),
      isMessageProcessed: vi.fn().mockResolvedValue(false),
    } as any;

    mockSystemUserConfig = {
      userId: '550e8400-e29b-41d4-a716-446655440000',
      tenantId: '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
    };

    mockLogger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    } as any;

    config = {
      connectionString:
        'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test',
      topicName: 'eventlog.createLogRequest',
      subscriptionName: 'event-log-svc',
      maxConcurrentCalls: 5,
      maxAutoLockRenewalDurationInMs: 30000,
    };

    consumer = new ServiceBusConsumer(
      config,
      mockMessageHandler,
      mockProcessingRepository,
      mockSystemUserConfig,
      mockLogger,
    );
  });

  afterEach(async () => {
    if (consumer.started) {
      await consumer.stop();
    }
    vi.resetAllMocks();
  });

  describe('constructor', () => {
    it('should create ServiceBusConsumer instance', () => {
      expect(consumer).toBeDefined();
      expect(consumer.started).toBe(false);
    });
  });

  describe('start', () => {
    it('should start successfully', async () => {
      await consumer.start();

      expect(consumer.started).toBe(true);
      expect(mockLogger.info).toHaveBeenCalledWith({
        attempt: 1,
        maxRetries: 4,
        topicName: config.topicName,
        subscriptionName: config.subscriptionName,
        event: 'starting_service_bus_consumer',
      });
      expect(mockLogger.info).toHaveBeenCalledWith({
        topicName: config.topicName,
        subscriptionName: config.subscriptionName,
        maxConcurrentCalls: 5,
        event: 'service_bus_consumer_started',
      });
    });

    it('should not start if already started', async () => {
      await consumer.start();
      await consumer.start(); // Second call

      expect(mockLogger.warn).toHaveBeenCalledWith('ServiceBusConsumer is already started');
    });

    it('should handle start errors gracefully', async () => {
      // Create consumer with no retries to get immediate error
      const configWithNoRetries = {
        ...config,
        retryOptions: { maxRetries: 0 },
      };
      const consumerWithNoRetries = new ServiceBusConsumer(
        configWithNoRetries,
        mockMessageHandler,
        mockProcessingRepository,
        mockSystemUserConfig,
        mockLogger,
      );

      const { ServiceBusClient } = await import('@azure/service-bus');
      (ServiceBusClient as any).mockImplementationOnce(() => {
        throw new Error('Connection failed');
      });

      await expect(consumerWithNoRetries.start()).rejects.toThrow('Connection failed');
      expect(consumerWithNoRetries.started).toBe(false);
    });
  });

  describe('stop', () => {
    it('should stop successfully', async () => {
      await consumer.start();
      await consumer.stop();

      expect(consumer.started).toBe(false);
      expect(mockLogger.info).toHaveBeenCalledWith('Stopping ServiceBusConsumer...');
      expect(mockLogger.info).toHaveBeenCalledWith('ServiceBusConsumer stopped successfully');
    });

    it('should not fail when stopping non-started consumer', async () => {
      await consumer.stop();

      expect(consumer.started).toBe(false);
    });

    it('should handle stop errors gracefully', async () => {
      await consumer.start();

      // Access the mock client from the ServiceBusClient constructor
      const { ServiceBusClient } = await import('@azure/service-bus');
      const mockClient = (ServiceBusClient as any).mock.results[0].value;
      mockClient.close.mockRejectedValueOnce(new Error('Close failed'));

      // The cleanup method catches and logs errors, so stop() should succeed
      await consumer.stop();
      expect(consumer.started).toBe(false);

      // Verify that the error was logged
      expect(mockLogger.warn).toHaveBeenCalledWith({
        error: 'Close failed',
        event: 'client_close_failed',
      });
    });
  });

  describe('message processing', () => {
    it('should process messages successfully', async () => {
      await consumer.start();

      // Get the mock client and receiver from the existing mocks
      const { ServiceBusClient } = await import('@azure/service-bus');
      const mockClient = (ServiceBusClient as any).mock.results[0].value;
      const mockReceiver = mockClient.createReceiver.mock.results[0].value;

      // Get the message processor from the subscribe call
      expect(mockReceiver.subscribe).toHaveBeenCalledTimes(1);
      const [[subscribeOptions]] = mockReceiver.subscribe.mock.calls;
      const messageProcessor = subscribeOptions.processMessage;

      // Mock message
      const mockMessage = {
        messageId: 'test-message-id',
        correlationId: 'test-correlation-id',
        body: {
          user_id: '550e8400-e29b-41d4-a716-446655440000',
          tenant_id: '550e8400-e29b-41d4-a716-446655440001',
          service: 'test-service',
          event_type: 'test.event',
          event_data: { test: 'data' },
          occurred_at: '2023-01-01T00:00:00Z',
        },
        applicationProperties: {},
      };

      // Process message
      await messageProcessor(mockMessage);

      expect(mockMessageHandler.handle).toHaveBeenCalledWith(
        mockMessage.body,
        mockMessage.applicationProperties,
      );
      expect(mockReceiver.completeMessage).toHaveBeenCalledWith(mockMessage);
    });

    it('should abandon message on processing error', async () => {
      // Make handler throw error
      vi.mocked(mockMessageHandler.handle).mockRejectedValueOnce(new Error('Processing failed'));

      await consumer.start();

      // Get the mock client and receiver from the existing mocks
      const { ServiceBusClient } = await import('@azure/service-bus');
      const mockClient = (ServiceBusClient as any).mock.results[0].value;
      const mockReceiver = mockClient.createReceiver.mock.results[0].value;

      const [[subscribeOptions]] = mockReceiver.subscribe.mock.calls;
      const messageProcessor = subscribeOptions.processMessage;

      const mockMessage = {
        messageId: 'test-message-id',
        correlationId: 'test-correlation-id',
        body: {
          user_id: '550e8400-e29b-41d4-a716-446655440000',
          tenant_id: '550e8400-e29b-41d4-a716-446655440001',
          service: 'test-service',
          event_type: 'test.event',
          event_data: { test: 'data' },
          occurred_at: '2023-01-01T00:00:00Z',
        },
        applicationProperties: {},
      };

      await expect(messageProcessor(mockMessage)).rejects.toThrow('Processing failed');

      expect(mockReceiver.abandonMessage).toHaveBeenCalledWith(mockMessage);
      expect(mockReceiver.completeMessage).not.toHaveBeenCalled();
    });

    it('should handle service bus errors', async () => {
      await consumer.start();

      // Get the mock client and receiver from the existing mocks
      const { ServiceBusClient } = await import('@azure/service-bus');
      const mockClient = (ServiceBusClient as any).mock.results[0].value;
      const mockReceiver = mockClient.createReceiver.mock.results[0].value;

      const [[subscribeOptions]] = mockReceiver.subscribe.mock.calls;
      const errorProcessor = subscribeOptions.processError;

      const mockErrorArgs = {
        error: new Error('Service Bus error'),
        errorSource: 'receive',
        entityPath: 'test-topic/subscriptions/test-subscription',
        fullyQualifiedNamespace: 'test.servicebus.windows.net',
      };

      await errorProcessor(mockErrorArgs);

      expect(mockLogger.error).toHaveBeenCalledWith({
        error: 'Service Bus error',
        errorSource: 'receive',
        entityPath: 'test-topic/subscriptions/test-subscription',
        fullyQualifiedNamespace: 'test.servicebus.windows.net',
        event: 'service_bus_error',
      });
    });
  });
});
