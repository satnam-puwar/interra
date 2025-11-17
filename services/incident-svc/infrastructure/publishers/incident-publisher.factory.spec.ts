import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ConfigurationError } from '@intterra/errors';

// We'll mock the AzureServiceBusIncidentPublisher to control its internal sender
const mockCreateMessageBatch = vi.fn();
const mockClose = vi.fn();

// Provide a pure mock for the publisher module so tests never import the real implementation
vi.mock('./azure-servicebus-incident-publisher', () => {
  return {
    AzureServiceBusIncidentPublisher: vi.fn().mockImplementation(() => ({
      // expose a fake _sender to be used by factory's initialization check
      _sender: {
        createMessageBatch: mockCreateMessageBatch,
      },
      close: mockClose,
    })),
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
    // createMessageBatch resolves and returns an object with tryAddMessage
    mockCreateMessageBatch.mockResolvedValue({ tryAddMessage: vi.fn().mockReturnValue(true) });

    const { createIncidentPublisher } = await import('./incident-publisher.factory');
    const pub = await createIncidentPublisher();
    expect(pub).toBeDefined();
    // get the mocked constructor from the mocked module
    const mocked = (await import('./azure-servicebus-incident-publisher')).AzureServiceBusIncidentPublisher as any;
    expect(mocked).toHaveBeenCalled();
  });

  it('retries connection check and throws when failing non-retryable or exhausted', async () => {
    vi.stubEnv('ENABLE_INCIDENT_PUBLISHING', 'true');
    vi.stubEnv('SB_CONN', 'Endpoint=sb://test;SharedAccessKeyName=k;SharedAccessKey=v');

    const err: any = new Error('boom');
    err.retryable = false; // non-retryable
    mockCreateMessageBatch.mockRejectedValue(err);

    const { createIncidentPublisher } = await import('./incident-publisher.factory');
    await expect(createIncidentPublisher()).rejects.toThrow();
    // close should have been attempted on publisher cleanup
    expect(mockClose).toHaveBeenCalled();
  });
});
