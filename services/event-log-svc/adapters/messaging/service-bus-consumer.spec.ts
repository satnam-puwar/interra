import { describe, it, beforeEach, afterEach, expect, vi, type MockedObject } from 'vitest';
import { ServiceBusConsumer, type ServiceBusConsumerConfig } from './service-bus-consumer';
import type { CreateLogMessageHandler } from './handlers/create-log.handler';
import type { IEventLogProcessingRepository } from '../../domain/repositories/event-log-processing.repo';
import type { SystemUserConfig } from '../../config/environment';
import type { Logger } from 'pino';
import type { ServiceBusClient, ServiceBusReceiver } from '@azure/service-bus';

function createMockReceiver(): MockedObject<ServiceBusReceiver> {
  return {
    // Required methods for tests
    subscribe: vi.fn(),
    completeMessage: vi.fn().mockResolvedValue(undefined),
    abandonMessage: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),

    // Add all required properties/methods to satisfy ServiceBusReceiver type
    identifier: 'mock-receiver',
    getMessageIterator: vi.fn(),
    receiveMessages: vi.fn(),
    receiveDeferredMessages: vi.fn(),
    renewMessageLock: vi.fn(),
    deadLetterMessage: vi.fn(),
    deferMessage: vi.fn(),
    peekMessages: vi.fn(),

    // Add missing properties to satisfy ServiceBusReceiver type
    entityPath: 'mock-entity-path',
    receiveMode: 'peekLock',
    get isClosed(): boolean {
      return false;
    },
  };
}

function createMockServiceBusClient(mockReceiver: ServiceBusReceiver): MockedObject<ServiceBusClient> {
  return {
    // Mocked methods
    createReceiver: vi.fn().mockReturnValue(mockReceiver),
    close: vi.fn().mockResolvedValue(undefined),

    // Required properties/methods to satisfy ServiceBusClient type
    fullyQualifiedNamespace: 'mock-namespace',
    identifier: 'mock-client',
    createSender: vi.fn(),

    // Add missing methods to satisfy ServiceBusClient type
    createRuleManager: vi.fn(),
    acceptSession: vi.fn(),
    acceptNextSession: vi.fn(),
  } as unknown as MockedObject<ServiceBusClient>;
}

function createMockEventLogProcessingRepository(): MockedObject<IEventLogProcessingRepository> {
  return {
    create: vi.fn().mockResolvedValue({
      id: 'test-processing-record-id',
      messageId: 'test-message-id',
      correlationId: 'test-correlation-id',
      tenantId: '550e8400-e29b-41d4-a716-446655440001',
      service: 'test-service',
      eventType: 'test.event',
      processingStatus: 'pending',
      messageSize: 100,
      maxRetries: 3,
      retryCount: 0,
      createdAt: new Date(),
      createdBy: '550e8400-e29b-41d4-a716-446655440000',
      updatedAt: new Date(),
      updatedBy: '550e8400-e29b-41d4-a716-446655440000',
    }),
    findByMessageId: vi.fn().mockResolvedValue(null),
    update: vi.fn().mockResolvedValue(undefined),
    isMessageProcessed: vi.fn().mockResolvedValue(false),
    findReadyForRetry: vi.fn().mockResolvedValue([]),
    cleanupOldRecords: vi.fn().mockResolvedValue(0),
  };
}

function createMockCreateLogMessageHandler(): MockedObject<CreateLogMessageHandler> {
  return {
    handle: vi.fn().mockResolvedValue(undefined),
  } as unknown as MockedObject<CreateLogMessageHandler>;
}

describe('ServiceBusConsumer', () => {
  let consumer: ServiceBusConsumer;
  let mockClient: ServiceBusClient;
  let mockReceiver: ServiceBusReceiver;
  let mockMessageHandler: CreateLogMessageHandler;
  let mockProcessingRepository: IEventLogProcessingRepository;
  let mockSystemUserConfig: SystemUserConfig;
  let mockLogger: Logger;
  let config: ServiceBusConsumerConfig;

  beforeEach(async () => {
    // Reset all mocks
    vi.clearAllMocks();

    mockReceiver = createMockReceiver();
    mockClient = createMockServiceBusClient(mockReceiver);
    mockMessageHandler = createMockCreateLogMessageHandler();
    mockProcessingRepository = createMockEventLogProcessingRepository();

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
      topicName: 'eventlog.createLogRequest',
      subscriptionName: 'event-log-svc',
      maxConcurrentCalls: 5,
    };

    consumer = new ServiceBusConsumer(
      mockClient,
      mockReceiver,
      config,
      mockMessageHandler,
      mockProcessingRepository,
      mockSystemUserConfig,
      mockLogger,
    );

    // Wait for auto-start to complete
    await new Promise(resolve => setTimeout(resolve, 10));
  });

  afterEach(async () => {
    if (consumer.started) {
      await consumer.stop();
    }
    vi.resetAllMocks();
  });

  describe('constructor', () => {
    it('should create ServiceBusConsumer instance and auto-start', () => {
      expect(consumer).toBeDefined();
      expect(consumer.started).toBe(true);
    });
  });

  describe('start', () => {
    it('should start successfully', async () => {
      await consumer.start();

      expect(consumer.started).toBe(true);
      expect(mockLogger.info).toHaveBeenCalledWith({
        event: 'starting_service_bus_consumer',
        subscriptionName: config.subscriptionName,
        topicName: config.topicName,
      });
      expect(mockLogger.info).toHaveBeenCalledWith({
        event: 'service_bus_consumer_started',
        topicName: config.topicName,
        subscriptionName: config.subscriptionName,
        maxConcurrentCalls: 5,
      });
    });

    it('should not start if already started', async () => {
      await consumer.start();
      await consumer.start(); // Second call

      expect(mockLogger.warn).toHaveBeenCalledWith('ServiceBusConsumer is already started');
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
      // Create a new consumer and don't start it
      const newConsumer = new ServiceBusConsumer(
        mockClient,
        mockReceiver,
        config,
        mockMessageHandler,
        mockProcessingRepository,
        mockSystemUserConfig,
        mockLogger,
      );

      // Wait for auto-start to complete
      await new Promise(resolve => setTimeout(resolve, 10));

      // Stop it immediately
      await newConsumer.stop();

      expect(newConsumer.started).toBe(false);
    });

    it('should handle stop errors gracefully', async () => {
      // Make the client.close throw an error
      vi.mocked(mockClient.close).mockRejectedValueOnce(new Error('Close failed'));

      await consumer.start();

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

      // Get the message processor from the subscribe call on our mock receiver
      const [[subscribeOptions]] = vi.mocked(mockReceiver.subscribe).mock.calls;
      const { processMessage: messageProcessor } = subscribeOptions;

      // Mock message (as any to avoid strict type checking for test simplicity)
      const mockMessage = {
        messageId: 'test-message-id',
        correlationId: 'test-correlation-id',
        body: {
          userId: '550e8400-e29b-41d4-a716-446655440000',
          tenantId: '550e8400-e29b-41d4-a716-446655440001',
          service: 'test-service',
          eventType: 'test.event',
          eventData: { test: 'data' },
          occurredAt: '2023-01-01T00:00:00Z',
        },
        applicationProperties: {},
      } as any;

      // Process message
      await messageProcessor(mockMessage);

      expect(mockMessageHandler.handle).toHaveBeenCalledWith(mockMessage.body, mockMessage.applicationProperties);
      expect(mockReceiver.completeMessage).toHaveBeenCalledWith(mockMessage);
    });

    it('should abandon message on processing error', async () => {
      // Make handler throw error
      vi.mocked(mockMessageHandler.handle).mockRejectedValueOnce(new Error('Processing failed'));

      await consumer.start();

      // Get the message processor from the subscribe call on our mock receiver
      const [[subscribeOptions]] = vi.mocked(mockReceiver.subscribe).mock.calls;
      const { processMessage: messageProcessor } = subscribeOptions;

      const mockMessage = {
        messageId: 'test-message-id',
        correlationId: 'test-correlation-id',
        body: {
          userId: '550e8400-e29b-41d4-a716-446655440001',
          tenantId: '550e8400-e29b-41d4-a716-446655440001',
          service: 'test-service',
          eventType: 'test.event',
          eventData: { test: 'data' },
          occurredAt: '2023-01-01T00:00:00Z',
        },
        applicationProperties: {},
      } as any;

      await expect(messageProcessor(mockMessage)).rejects.toThrow('Processing failed');

      expect(mockReceiver.abandonMessage).toHaveBeenCalledWith(mockMessage);
      expect(mockReceiver.completeMessage).not.toHaveBeenCalled();
    });

    it('should handle service bus errors', async () => {
      await consumer.start();

      // Get the error processor from the subscribe call on our mock receiver
      const [[subscribeOptions]] = vi.mocked(mockReceiver.subscribe).mock.calls;
      const { processError: errorProcessor } = subscribeOptions;

      const mockErrorArgs = {
        error: new Error('Service Bus error'),
        errorSource: 'receive' as const,
        entityPath: 'test-topic/subscriptions/test-subscription',
        fullyQualifiedNamespace: 'test.servicebus.windows.net',
        identifier: 'test-identifier',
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
