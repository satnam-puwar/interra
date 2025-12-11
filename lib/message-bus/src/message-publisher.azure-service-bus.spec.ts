import type { ServiceBusClient, ServiceBusSender } from '@azure/service-bus';
import { describe, expect, it, vi, beforeEach, afterEach, type MockedObject } from 'vitest';
import { AzureServiceBusMessagePublisher } from './message-publisher.azure-service-bus';

const defaultConfig = {
  connectionString: 'Endpoint=sb://test/;SharedAccessKeyName=name;SharedAccessKey=key',
  topicName: 'test-topic',
  retryConfig: {
    maxRetries: 2,
    retryDelayMs: 5,
    maxRetryDelayMs: 10,
  },
};

describe('AzureServiceBusMessagePublisher', () => {
  let client: MockedObject<ServiceBusClient>;
  let sender: MockedObject<ServiceBusSender>;

  type Sleepable = { sleep: (ms: number) => Promise<void> };

  const spyOnSleep = (): ReturnType<typeof vi.spyOn> =>
    vi.spyOn(AzureServiceBusMessagePublisher as unknown as Sleepable, 'sleep').mockResolvedValue() as ReturnType<
      typeof vi.spyOn
    >;

  beforeEach(() => {
    client = {
      close: vi.fn(),
    } as unknown as MockedObject<ServiceBusClient>;

    sender = {
      sendMessages: vi.fn(),
      close: vi.fn(),
    } as unknown as MockedObject<ServiceBusSender>;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('publishes a single message successfully', async () => {
    sender.sendMessages.mockResolvedValue();
    const publisher = new AzureServiceBusMessagePublisher(client, sender, defaultConfig);
    const payload = { test: 'message' };

    const result = await publisher.publish(payload);

    expect(sender.sendMessages).toHaveBeenCalledWith({
      body: payload,
      contentType: 'application/json',
    });
    expect(result).toEqual({ success: true, message: payload });
  });

  it('retries publish on failure before succeeding', async () => {
    const transientError = new Error('transient error');
    sender.sendMessages.mockRejectedValueOnce(transientError);
    sender.sendMessages.mockResolvedValueOnce();

    const sleepSpy = spyOnSleep();

    const publisher = new AzureServiceBusMessagePublisher(client, sender, {
      ...defaultConfig,
      retryConfig: { maxRetries: 1, retryDelayMs: 1, maxRetryDelayMs: 2 },
    });

    const payload = { attempt: 1 };
    const result = await publisher.publish(payload);

    expect(sender.sendMessages).toHaveBeenCalledTimes(2);
    expect(sleepSpy).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ success: true, message: payload });
  });

  it('returns failure after exhausting retries', async () => {
    sender.sendMessages.mockRejectedValue(new Error('permanent failure'));
    const sleepSpy = spyOnSleep();

    const publisher = new AzureServiceBusMessagePublisher(client, sender, {
      ...defaultConfig,
      retryConfig: { maxRetries: 2, retryDelayMs: 1, maxRetryDelayMs: 2 },
    });

    const payload = { id: 1 };
    const result = await publisher.publish(payload);

    expect(sender.sendMessages).toHaveBeenCalledTimes(3); // maxRetries + initial attempt
    expect(sleepSpy).toHaveBeenCalledTimes(2);
    expect(result).toEqual({ success: false, error: 'permanent failure', message: payload });
  });

  it('publishes a batch of messages successfully', async () => {
    sender.sendMessages.mockResolvedValue();
    const publisher = new AzureServiceBusMessagePublisher(client, sender, defaultConfig);
    const messages = [{ foo: 'bar' }, { foo: 'baz' }];

    const result = await publisher.publishBatch(messages);

    expect(sender.sendMessages).toHaveBeenCalledWith(
      messages.map(message => ({ body: message, contentType: 'application/json' })),
    );
    expect(result).toEqual([
      { success: true, message: messages[0] },
      { success: true, message: messages[1] },
    ]);
  });

  it('returns failures for a batch when retries are exhausted', async () => {
    sender.sendMessages.mockRejectedValue(new Error('batch failure'));
    const sleepSpy = spyOnSleep();

    const publisher = new AzureServiceBusMessagePublisher(client, sender, {
      ...defaultConfig,
      retryConfig: { maxRetries: 1, retryDelayMs: 1, maxRetryDelayMs: 2 },
    });

    const messages = [{ foo: 'bar' }];
    const result = await publisher.publishBatch(messages);

    expect(sender.sendMessages).toHaveBeenCalledTimes(2); // initial attempt + one retry
    expect(sleepSpy).toHaveBeenCalledTimes(1);
    expect(result).toEqual([{ success: false, error: 'batch failure', message: messages[0] }]);
  });

  it('closes the sender and client', async () => {
    const publisher = new AzureServiceBusMessagePublisher(client, sender, defaultConfig);

    await publisher.close();

    expect(sender.close).toHaveBeenCalledTimes(1);
    expect(client.close).toHaveBeenCalledTimes(1);
  });
});
