import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createEventLogServiceContainer } from './di';
import { UUID } from '@intterra/shared-domain/value-objects';
import { ConfigurationError } from '@intterra/errors';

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

// Mock database connection
vi.mock('pg', () => ({
  default: {
    Pool: vi.fn(() => ({
      connect: vi.fn().mockResolvedValue({
        query: vi.fn().mockResolvedValue({ rows: [{ test: 1 }] }),
        release: vi.fn(),
      }),
      query: vi.fn().mockResolvedValue({ rows: [{ test: 1 }] }),
      end: vi.fn(),
      on: vi.fn(),
      removeListener: vi.fn(),
    })),
  },
}));

describe('Event Log Service Integration', () => {
  beforeEach(() => {
    vi.stubEnv('DB_HOST', 'localhost');
    vi.stubEnv('DB_PORT', '5432');
    vi.stubEnv('DB_USER', 'test');
    vi.stubEnv('DB_PASSWORD', 'test');
    vi.stubEnv('DB_NAME', 'test');
    vi.stubEnv('AUTHZ_IGNORE_AUTHORIZATION', 'true');
    vi.stubEnv('SYSTEM_USER_ID', new UUID().attributes.value);
    vi.stubEnv('SYSTEM_TENANT_ID', new UUID().attributes.value);
  });

  it('should create container without ServiceBusConsumer when no connection string is provided', async () => {
    const mockLogger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    } as any;

    const container = await createEventLogServiceContainer(mockLogger);

    expect(container).toBeDefined();
    expect(container.eventService).toBeDefined();
    expect(container.eventTypeService).toBeDefined();
    expect(container.serviceBusConsumer).toBeUndefined();
  });

  it('should create container with ServiceBusConsumer when connection string is provided', async () => {
    vi.stubEnv(
      'AZURE_SERVICE_BUS_CONNECTION_STRING',
      'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test',
    );
    vi.stubEnv('AZURE_SERVICE_BUS_TOPIC_NAME', 'test-topic');
    vi.stubEnv('AZURE_SERVICE_BUS_SUBSCRIPTION_NAME', 'test-sub');
    vi.stubEnv('SYSTEM_USER_ID', new UUID().attributes.value);
    vi.stubEnv('SYSTEM_TENANT_ID', new UUID().attributes.value);

    const mockLogger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    } as any;

    const container = await createEventLogServiceContainer(mockLogger);

    expect(container).toBeDefined();
    expect(container.eventService).toBeDefined();
    expect(container.eventTypeService).toBeDefined();
    expect(container.serviceBusConsumer).toBeDefined();
    expect(container.serviceBusConsumer!.started).toBe(false);
  });

  it('should handle ServiceBusConsumer configuration errors gracefully', async () => {
    vi.stubEnv('AZURE_SERVICE_BUS_CONNECTION_STRING', 'invalid-connection-string');
    vi.stubEnv('AZURE_SERVICE_BUS_TOPIC_NAME', 'test-topic');
    vi.stubEnv('AZURE_SERVICE_BUS_SUBSCRIPTION_NAME', 'test-sub');
    vi.stubEnv('SYSTEM_USER_ID', new UUID().attributes.value);
    vi.stubEnv('SYSTEM_TENANT_ID', new UUID().attributes.value);
    const mockLogger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    } as any;

    // Test that ServiceBusConsumer is created but should handle errors when started
    const container = await createEventLogServiceContainer(mockLogger);

    expect(container).toBeDefined();
    expect(container.serviceBusConsumer).toBeDefined();
    expect(container.serviceBusConsumer!.started).toBe(false);
  });

  it('should handle ServiceBusConsumer throw ConfigurationError when SYSTEM_USER_ID is missing', async () => {
    vi.stubEnv('AZURE_SERVICE_BUS_CONNECTION_STRING', 'invalid-connection-string');
    vi.stubEnv('AZURE_SERVICE_BUS_TOPIC_NAME', 'test-topic');
    vi.stubEnv('AZURE_SERVICE_BUS_SUBSCRIPTION_NAME', 'test-sub');
    vi.stubEnv('SYSTEM_USER_ID', '');
    vi.stubEnv('SYSTEM_TENANT_ID', new UUID().attributes.value);

    const mockLogger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    } as any;

    // throw errors when the SYSTEM_USER_ID is missing
    await expect(createEventLogServiceContainer(mockLogger)).rejects.toThrowError(
      ConfigurationError,
    );
  });

  it('should handle ServiceBusConsumer throw ConfigurationError when SYSTEM_USER_ID is missing', async () => {
    vi.stubEnv('AZURE_SERVICE_BUS_CONNECTION_STRING', 'invalid-connection-string');
    vi.stubEnv('AZURE_SERVICE_BUS_TOPIC_NAME', 'test-topic');
    vi.stubEnv('AZURE_SERVICE_BUS_SUBSCRIPTION_NAME', 'test-sub');
    vi.stubEnv('SYSTEM_USER_ID', new UUID().attributes.value);
    vi.stubEnv('SYSTEM_TENANT_ID', '');

    const mockLogger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    } as any;

    // throw errors when the SYSTEM_TENANT_ID is missing
    await expect(createEventLogServiceContainer(mockLogger)).rejects.toThrowError(
      ConfigurationError,
    );
  });
});
