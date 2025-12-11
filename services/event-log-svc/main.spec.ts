import { ConfigurationError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import { getConfigFromEnvironment, resetEnvironment } from 'config/environment';
import type { BaseLogger } from 'pino';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEventLogServiceContainer } from '@src/bootstrap';
import { createMockLogger } from 'tests/fixtures';

// Mock Azure Service Bus
vi.mock('@azure/service-bus', () => ({
  ServiceBusClient: vi.fn(() => ({
    createReceiver: vi.fn(() => ({
      subscribe: vi.fn(),
      close: vi.fn(),
    })),
    close: vi.fn(),
  })),
  ServiceBusAdministrationClient: vi.fn(() => ({
    topicExists: vi.fn().mockResolvedValue(true),
    subscriptionExists: vi.fn().mockResolvedValue(true),
    createTopic: vi.fn().mockResolvedValue(undefined),
    createSubscription: vi.fn().mockResolvedValue(undefined),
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
  let mockLogger: BaseLogger;

  beforeEach(() => {
    mockLogger = createMockLogger();

    vi.stubEnv('JWT_SECRET', 'test-jwt-secret-for-testing-only');
    vi.stubEnv('PG_CONNECTION_STRING', 'postgresql://local-admin:local-dev@dev-pg-1:5432/event_log');
    vi.stubEnv('AUTHZ_IGNORE_AUTHORIZATION', 'true');
    vi.stubEnv('SYSTEM_USER_ID', new UUID().attributes.value);
    vi.stubEnv('SYSTEM_TENANT_ID', new UUID().attributes.value);
  });

  afterEach(() => {
    vi.resetAllMocks();
    vi.unstubAllEnvs();
    resetEnvironment();
  });

  it('should create container without ServiceBusConsumer when no connection string is provided', async () => {
    vi.stubEnv('EVENT_LOG_USE_MOCK', 'true');

    const config = getConfigFromEnvironment();
    const container = await createEventLogServiceContainer({ config, logger: mockLogger });

    expect(container).toBeDefined();
    expect(container.authorizationService).toBeDefined();
    expect(container.dbService).toBeDefined();
    expect(container.eventLogPublisher).toBeDefined();
    expect(container.eventLogRepository).toBeDefined();
    expect(container.eventTypeRepository).toBeDefined();
    expect(container.mediator).toBeDefined();
    expect(container.piiAccessLogRepository).toBeDefined();
    expect(container.piiClassificationRuleRepository).toBeDefined();
    expect(container.piiClassifier).toBeDefined();
    expect(container.piiHandler).toBeDefined();
    expect(container.retentionPolicyRepository).toBeDefined();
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

    const config = getConfigFromEnvironment();
    const container = await createEventLogServiceContainer({ config, logger: mockLogger });

    expect(container).toBeDefined();
    expect(container).toBeDefined();
    expect(container.authorizationService).toBeDefined();
    expect(container.dbService).toBeDefined();
    expect(container.eventLogPublisher).toBeDefined();
    expect(container.eventLogRepository).toBeDefined();
    expect(container.eventTypeRepository).toBeDefined();
    expect(container.mediator).toBeDefined();
    expect(container.piiAccessLogRepository).toBeDefined();
    expect(container.piiClassificationRuleRepository).toBeDefined();
    expect(container.piiClassifier).toBeDefined();
    expect(container.piiHandler).toBeDefined();
    expect(container.retentionPolicyRepository).toBeDefined();
    expect(container.serviceBusConsumer).toBeDefined();
    expect(container.serviceBusConsumer!.started).toBe(true);
  });

  it('should handle ServiceBusConsumer configuration errors gracefully', async () => {
    vi.stubEnv('AZURE_SERVICE_BUS_CONNECTION_STRING', 'invalid-connection-string');
    vi.stubEnv('AZURE_SERVICE_BUS_TOPIC_NAME', 'test-topic');
    vi.stubEnv('AZURE_SERVICE_BUS_SUBSCRIPTION_NAME', 'test-sub');
    vi.stubEnv('SYSTEM_USER_ID', new UUID().attributes.value);
    vi.stubEnv('SYSTEM_TENANT_ID', new UUID().attributes.value);

    // Test that ServiceBusConsumer is created and auto-started
    const config = getConfigFromEnvironment();
    const container = await createEventLogServiceContainer({ config, logger: mockLogger });

    expect(container).toBeDefined();
    expect(container.serviceBusConsumer).toBeDefined();
    expect(container.serviceBusConsumer!.started).toBe(true);
  });

  it('should handle ServiceBusConsumer throw ConfigurationError when SYSTEM_USER_ID is missing', () => {
    vi.stubEnv('AZURE_SERVICE_BUS_CONNECTION_STRING', 'invalid-connection-string');
    vi.stubEnv('AZURE_SERVICE_BUS_TOPIC_NAME', 'test-topic');
    vi.stubEnv('AZURE_SERVICE_BUS_SUBSCRIPTION_NAME', 'test-sub');
    vi.stubEnv('SYSTEM_USER_ID', '');
    vi.stubEnv('SYSTEM_TENANT_ID', new UUID().attributes.value);

    // throw errors when the SYSTEM_USER_ID is missing
    expect(getConfigFromEnvironment).toThrowError(ConfigurationError);
  });

  it('should handle ServiceBusConsumer throw ConfigurationError when SYSTEM_USER_ID is missing', () => {
    vi.stubEnv('SYSTEM_USER_ID', new UUID().attributes.value);
    vi.stubEnv('SYSTEM_TENANT_ID', '');

    // throw errors when the SYSTEM_TENANT_ID is missing
    expect(getConfigFromEnvironment).toThrowError(ConfigurationError);
  });
});
