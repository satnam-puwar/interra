import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AzureServiceBusIncidentPublisher } from './azure-servicebus-incident-publisher';
import type { PublicIncidentEvent } from '@domain/interfaces/incident-publisher.interface';

// Mock ServiceBusClient and ServiceBusSender
const mockSendMessages = vi.fn();
const mockCloseSender = vi.fn();
const mockCloseClient = vi.fn();
const mockCreateSender = vi.fn().mockReturnValue({
  sendMessages: mockSendMessages,
  close: mockCloseSender,
});

vi.mock('@azure/service-bus', () => ({
  ServiceBusClient: vi.fn().mockImplementation(() => ({
    createSender: mockCreateSender,
    close: mockCloseClient,
  })),
}));

describe('AzureServiceBusIncidentPublisher', () => {
  const validConn = 'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test';
  const queue = 'incident-processor';

  const sampleEvent: PublicIncidentEvent = {
    incident: {
      id: { attributes: { value: '11111111-1111-1111-1111-111111111111' } } as any,
      // ... other incident properties not required for tests
    } as any,
  } as any;

  beforeEach(() => {
    vi.clearAllMocks();
    // default success
    mockSendMessages.mockResolvedValue(undefined);
  });

  describe('constructor', () => {
    it('creates publisher with valid params', () => {
      const p = new AzureServiceBusIncidentPublisher(validConn, queue);
      expect(p).toBeDefined();
      expect(mockCreateSender).toHaveBeenCalledWith(queue);
    });

    it('throws if connection string empty', () => {
      expect(() => new AzureServiceBusIncidentPublisher('')).toThrow('Service Bus connection string is required');
    });

    it('throws if queue name empty', () => {
      expect(() => new AzureServiceBusIncidentPublisher(validConn, '')).toThrow('Service Bus queue name is required');
    });
  });

  describe('publish', () => {
    it('sends message successfully', async () => {
      const p = new AzureServiceBusIncidentPublisher(validConn, queue);
      await p.publish(sampleEvent);
      expect(mockSendMessages).toHaveBeenCalledTimes(1);
      const [[msg]] = mockSendMessages.mock.calls;
      expect(msg.body).toBe(sampleEvent);
      expect(msg.messageId).toBe('11111111-1111-1111-1111-111111111111');
    });

    it('retries on transient errors and succeeds', async () => {
      const p = new AzureServiceBusIncidentPublisher(validConn, queue);

      mockSendMessages
        .mockRejectedValueOnce(new Error('transient'))
        .mockResolvedValueOnce(undefined);

      await p.publish(sampleEvent);
      expect(mockSendMessages).toHaveBeenCalledTimes(2);
    });

    it('throws after retries exhausted', async () => {
      const p = new AzureServiceBusIncidentPublisher(validConn, queue);
      mockSendMessages.mockRejectedValue(new Error('permanent'));

      await expect(p.publish(sampleEvent)).rejects.toThrow('Failed to publish public incident to Service Bus');

    // attempted 4 times (initial + 3 retries) because publisher retryDelays length is 3
    expect(mockSendMessages).toHaveBeenCalledTimes(4);
    }, 10000);
  });

  describe('close', () => {
    it('closes sender and client', async () => {
      const p = new AzureServiceBusIncidentPublisher(validConn, queue);
      await p.close();
      expect(mockCloseSender).toHaveBeenCalled();
      expect(mockCloseClient).toHaveBeenCalled();
    });
  });
});
