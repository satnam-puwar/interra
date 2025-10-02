import { describe, it, beforeEach, afterEach, expect, vi } from 'vitest';
import { ServiceBusConsumer, type ServiceBusConsumerConfig } from './service-bus-consumer';
import type { CreateLogMessageHandler } from './handlers/create-log.handler';
import type { Logger } from 'pino';

// Mock Azure Service Bus
vi.mock('@azure/service-bus', () => ({
  ServiceBusClient: vi.fn(() => ({
    createReceiver: vi.fn(() => ({
      subscribe: vi.fn(),
      close: vi.fn(),
    })),
    close: vi.fn(),
  })),
}));

describe('ServiceBusConsumer', () => {
  let consumer: ServiceBusConsumer;
  let mockMessageHandler: CreateLogMessageHandler;
  let mockLogger: Logger;
  let config: ServiceBusConsumerConfig;

  beforeEach(() => {
    mockMessageHandler = {
      handle: vi.fn(),
    } as unknown as CreateLogMessageHandler;

    mockLogger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    } as unknown as Logger;

    config = {
      connectionString: 'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test',
      topicName: 'eventlog.createLogRequest',
      subscriptionName: 'event-log-svc',
      maxConcurrentCalls: 5,
      maxAutoLockRenewalDurationInMs: 30000,
    };

    consumer = new ServiceBusConsumer(config, mockMessageHandler, mockLogger);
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
      expect(mockLogger.info).toHaveBeenCalledWith('Starting ServiceBusConsumer...');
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
      const { ServiceBusClient } = await import('@azure/service-bus');
      (ServiceBusClient as any).mockImplementationOnce(() => {
        throw new Error('Connection failed');
      });

      await expect(consumer.start()).rejects.toThrow('Connection failed');
      expect(consumer.started).toBe(false);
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
      
      const { ServiceBusClient } = await import('@azure/service-bus');
      const mockClient = (ServiceBusClient as any).mock.results[0].value;
      mockClient.close.mockRejectedValueOnce(new Error('Close failed'));

      await expect(consumer.stop()).rejects.toThrow('Close failed');
    });
  });

  describe('message processing', () => {
    it('should process messages successfully', async () => {
      const { ServiceBusClient } = await import('@azure/service-bus');
      const mockReceiver = {
        subscribe: vi.fn(),
        completeMessage: vi.fn(),
        abandonMessage: vi.fn(),
        close: vi.fn(),
      };
      
      const mockClient = {
        createReceiver: vi.fn(() => mockReceiver),
        close: vi.fn(),
      };
      
      (ServiceBusClient as any).mockImplementationOnce(() => mockClient);

      await consumer.start();

      // Get the message processor from the subscribe call
      expect(mockReceiver.subscribe).toHaveBeenCalledTimes(1);
      const subscribeCall = mockReceiver.subscribe.mock.calls[0];
      const messageProcessor = subscribeCall[0];

      // Mock message
      const mockMessage = {
        messageId: 'test-message-id',
        correlationId: 'test-correlation-id',
        body: { test: 'data' },
        applicationProperties: {},
      };

      // Process message
      await messageProcessor.processMessage(mockMessage);

      expect(mockMessageHandler.handle).toHaveBeenCalledWith(
        mockMessage.body,
        mockMessage.applicationProperties
      );
      expect(mockReceiver.completeMessage).toHaveBeenCalledWith(mockMessage);
    });

    it('should abandon message on processing error', async () => {
      const { ServiceBusClient } = await import('@azure/service-bus');
      const mockReceiver = {
        subscribe: vi.fn(),
        completeMessage: vi.fn(),
        abandonMessage: vi.fn(),
        close: vi.fn(),
      };
      
      const mockClient = {
        createReceiver: vi.fn(() => mockReceiver),
        close: vi.fn(),
      };
      
      (ServiceBusClient as any).mockImplementationOnce(() => mockClient);

      // Make handler throw error
      vi.mocked(mockMessageHandler.handle).mockRejectedValueOnce(new Error('Processing failed'));

      await consumer.start();

      const subscribeCall = mockReceiver.subscribe.mock.calls[0];
      const messageProcessor = subscribeCall[0];

      const mockMessage = {
        messageId: 'test-message-id',
        correlationId: 'test-correlation-id',
        body: { test: 'data' },
        applicationProperties: {},
      };

      await expect(messageProcessor.processMessage(mockMessage)).rejects.toThrow('Processing failed');
      
      expect(mockReceiver.abandonMessage).toHaveBeenCalledWith(mockMessage);
      expect(mockReceiver.completeMessage).not.toHaveBeenCalled();
    });

    it('should handle service bus errors', async () => {
      const { ServiceBusClient } = await import('@azure/service-bus');
      const mockReceiver = {
        subscribe: vi.fn(),
        close: vi.fn(),
      };
      
      const mockClient = {
        createReceiver: vi.fn(() => mockReceiver),
        close: vi.fn(),
      };
      
      (ServiceBusClient as any).mockImplementationOnce(() => mockClient);

      await consumer.start();

      const subscribeCall = mockReceiver.subscribe.mock.calls[0];
      const errorProcessor = subscribeCall[0];

      const mockErrorArgs = {
        error: new Error('Service Bus error'),
        errorSource: 'receive',
        entityPath: 'test-topic/subscriptions/test-subscription',
        fullyQualifiedNamespace: 'test.servicebus.windows.net',
      };

      await errorProcessor.processError(mockErrorArgs);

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