import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AzureServiceBusIncidentPublisher } from './azure-servicebus-incident-publisher';
import type { PublicIncidentEvent } from '@domain/interfaces/incident-publisher.interface';
import type { Event } from '@intterra/event-log';
import type { ServiceBusClient } from '@azure/service-bus';

// Mock ServiceBusSender
const mockSendMessages = vi.fn();
const mockCloseSender = vi.fn();

// Mock ServiceBusClient
const mockCloseClient = vi.fn();
const mockCreateSender = vi.fn().mockReturnValue({
  sendMessages: mockSendMessages,
  close: mockCloseSender,
});

const createMockClient = (): ServiceBusClient =>
  ({
    createSender: mockCreateSender,
    close: mockCloseClient,
  }) as unknown as ServiceBusClient;

describe('AzureServiceBusIncidentPublisher', () => {
  const queue = 'incident-processor';

  const sampleEvent: Event<PublicIncidentEvent> = {
    userId: '11111111-1111-1111-1111-111111111111',
    tenantId: '22222222-2222-2222-2222-222222222222',
    service: 'incident-svc',
    eventType: 'incident.published',
    occurredAt: new Date().toISOString(),
    eventData: {
      incident: {
        id: { attributes: { value: '33333333-3333-3333-3333-333333333333' } } as any,
        // ... other incident properties not required for tests
      } as any,
      counties: [],
      agencies: [],
      perimeters: [],
      eventType: 'CREATED',
      publishedAt: Date.now(),
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    // default success
    mockSendMessages.mockResolvedValue(undefined);
  });

  describe('constructor', () => {
    it('creates publisher with valid params', () => {
      const mockClient = createMockClient();
      const p = new AzureServiceBusIncidentPublisher(mockClient, queue);
      expect(p).toBeDefined();
      expect(mockCreateSender).toHaveBeenCalledWith(queue);
    });

    it('throws if queue name empty', () => {
      const mockClient = createMockClient();
      expect(() => new AzureServiceBusIncidentPublisher(mockClient, '')).toThrow('Service Bus queue name is required');
    });
  });

  describe('publish', () => {
    it('sends message successfully', async () => {
      const mockClient = createMockClient();
      const p = new AzureServiceBusIncidentPublisher(mockClient, queue);
      const result = await p.publish(sampleEvent);

      expect(result.success).toBe(true);
      expect(result.event).toBe(sampleEvent);
      expect(mockSendMessages).toHaveBeenCalledTimes(1);

      const [[msg]] = mockSendMessages.mock.calls;
      expect(msg.body).toBe(sampleEvent);
      expect(msg.messageId).toContain(sampleEvent.tenantId);
      expect(msg.messageId).toContain(sampleEvent.eventType);
    });

    it('retries on transient errors and succeeds', async () => {
      const mockClient = createMockClient();
      const p = new AzureServiceBusIncidentPublisher(mockClient, queue);

      mockSendMessages.mockRejectedValueOnce(new Error('transient')).mockResolvedValueOnce(undefined);

      const result = await p.publish(sampleEvent);
      expect(result.success).toBe(true);
      expect(mockSendMessages).toHaveBeenCalledTimes(2);
    });

    it('returns error after retries exhausted', async () => {
      const mockClient = createMockClient();
      const p = new AzureServiceBusIncidentPublisher(mockClient, queue);
      mockSendMessages.mockRejectedValue(new Error('permanent'));

      const result = await p.publish(sampleEvent);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Failed to publish event to Service Bus');
      expect(result.event).toBe(sampleEvent);

      // attempted 4 times (initial + 3 retries) because publisher retryDelays length is 3
      expect(mockSendMessages).toHaveBeenCalledTimes(4);
    }, 10000);
  });

  describe('close', () => {
    it('closes sender and client', async () => {
      const mockClient = createMockClient();
      const p = new AzureServiceBusIncidentPublisher(mockClient, queue);
      await p.close();
      expect(mockCloseSender).toHaveBeenCalled();
      expect(mockCloseClient).toHaveBeenCalled();
    });
  });
});
