import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ConfigurationError } from '@intterra/errors';

const mockClose = vi.fn();
const mockPublisherInstance = {
  publish: vi.fn(),
  publishBatch: vi.fn(),
  close: mockClose,
};

// Mock the static create method
const mockCreate = vi.fn();

// Provide a pure mock for the publisher module so tests never import the real implementation
vi.mock('./azure-servicebus-incident-publisher', () => {
  return {
    AzureServiceBusIncidentPublisher: {
      create: mockCreate,
    },
  };
});

describe('createIncidentPublisher', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns null when publishing disabled via ENABLE_INCIDENT_PUBLISHING=false', async () => {
    vi.stubEnv('ENABLE_INCIDENT_PUBLISHING', 'false');
    // import after stubbing env to ensure factory reads current env
    const { createIncidentPublisher } = await import('./incident-publisher.factory');
    const res = await createIncidentPublisher();
    expect(res).toBeNull();
  });

  it('throws ConfigurationError when SB_CONN missing', async () => {
    // ensure no SB_CONN is set
    vi.unstubAllEnvs();
    vi.stubEnv('ENABLE_INCIDENT_PUBLISHING', 'true');
    vi.stubEnv('SB_CONN', '');
    const { createIncidentPublisher } = await import('./incident-publisher.factory');
    await expect(createIncidentPublisher()).rejects.toBeInstanceOf(ConfigurationError);
  });

  it('creates publisher and returns instance when connection check succeeds', async () => {
    vi.stubEnv('ENABLE_INCIDENT_PUBLISHING', 'true');
    vi.stubEnv('SB_CONN', 'Endpoint=sb://test;SharedAccessKeyName=k;SharedAccessKey=v');
    // Mock successful publisher creation
    mockCreate.mockResolvedValue(mockPublisherInstance);

    const { createIncidentPublisher } = await import('./incident-publisher.factory');
    const pub = await createIncidentPublisher();
    expect(pub).toBeDefined();
    expect(pub).toBe(mockPublisherInstance);
    expect(mockCreate).toHaveBeenCalledWith(expect.anything(), 'incident-processor');
  });

  it('retries connection check and throws when failing non-retryable or exhausted', async () => {
    vi.stubEnv('ENABLE_INCIDENT_PUBLISHING', 'true');
    vi.stubEnv('SB_CONN', 'Endpoint=sb://test;SharedAccessKeyName=k;SharedAccessKey=v');

    const err: any = new Error('Failed to connect to Service Bus');
    mockCreate.mockRejectedValue(err);

    const { createIncidentPublisher } = await import('./incident-publisher.factory');
    await expect(createIncidentPublisher()).rejects.toThrow('Failed to connect to Service Bus');
    expect(mockCreate).toHaveBeenCalled();
  });
});
