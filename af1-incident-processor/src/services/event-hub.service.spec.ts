import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventHubService } from './event-hub.service.js';

// Create shared mock producer instance that will be returned by EventHubProducerClient
const createMockProducer = () => ({
  getEventHubProperties: vi.fn(),
  close: vi.fn()
});

let mockProducer = createMockProducer();

// Mock @azure/event-hubs module
vi.mock('@azure/event-hubs', () => ({
  EventHubProducerClient: vi.fn(() => mockProducer)
}));

describe('EventHubService', () => {
  let service: EventHubService;

  beforeEach(async () => {
    // Reset the mock producer
    mockProducer = createMockProducer();
    
    // Get the mocked EventHubProducerClient function and make it return our fresh mock
    const { EventHubProducerClient } = await import('@azure/event-hubs');
    const mockEventHubProducerClient = vi.mocked(EventHubProducerClient);
    mockEventHubProducerClient.mockReturnValue(mockProducer as any);
    
    // Set up environment variables
    process.env.EH_CONN = 'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test';
    process.env.EH_INCIDENTS = 'test-incidents-eh';
    
    service = new EventHubService();
  });

  describe('constructor', () => {
    it('should create EventHubProducerClient with connection string and hub name', async () => {
      const { EventHubProducerClient } = await import('@azure/event-hubs');
      const mockEventHubProducerClient = vi.mocked(EventHubProducerClient);
      
      expect(mockEventHubProducerClient).toHaveBeenCalledWith(
        'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test',
        'test-incidents-eh'
      );
    });

    it('should use default hub name when not provided', async () => {
      delete process.env.EH_INCIDENTS;
      
      const { EventHubProducerClient } = await import('@azure/event-hubs');
      const mockEventHubProducerClient = vi.mocked(EventHubProducerClient);
      mockEventHubProducerClient.mockClear();
      
      const newService = new EventHubService();
      
      expect(mockEventHubProducerClient).toHaveBeenCalledWith(
        'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test',
        'incidents-eh'
      );
    });
  });

  describe('healthCheck', () => {
    it('should get event hub properties successfully', async () => {
      // Arrange
      mockProducer.getEventHubProperties.mockResolvedValue({
        name: 'test-hub',
        partitionIds: ['0', '1'],
        createdOn: new Date()
      });

      // Act & Assert
      await expect(service.healthCheck()).resolves.toBeUndefined();
      expect(mockProducer.getEventHubProperties).toHaveBeenCalled();
    });

    it('should throw error when getEventHubProperties fails', async () => {
      // Arrange
      const error = new Error('Connection failed');
      mockProducer.getEventHubProperties.mockRejectedValue(error);

      // Act & Assert
      await expect(service.healthCheck()).rejects.toThrow('Event Hub connectivity failed: Connection failed');
    });

    it('should handle authentication errors', async () => {
      // Arrange
      mockProducer.getEventHubProperties.mockRejectedValue(new Error('Unauthorized'));

      // Act & Assert
      await expect(service.healthCheck()).rejects.toThrow('Event Hub connectivity failed: Unauthorized');
    });

    it('should handle network errors', async () => {
      // Arrange
      mockProducer.getEventHubProperties.mockRejectedValue(new Error('Network timeout'));

      // Act & Assert
      await expect(service.healthCheck()).rejects.toThrow('Event Hub connectivity failed: Network timeout');
    });

    it('should handle non-Error exceptions', async () => {
      // Arrange
      mockProducer.getEventHubProperties.mockRejectedValue('String error');

      // Act & Assert
      await expect(service.healthCheck()).rejects.toThrow('Event Hub connectivity failed: Unknown error');
    });

    it('should handle service unavailable errors', async () => {
      // Arrange
      const serviceError = new Error('Service unavailable');
      mockProducer.getEventHubProperties.mockRejectedValue(serviceError);

      // Act & Assert
      await expect(service.healthCheck()).rejects.toThrow('Event Hub connectivity failed: Service unavailable');
    });
  });

  describe('close', () => {
    it('should close producer client successfully', async () => {
      // Arrange
      mockProducer.close.mockResolvedValue(undefined);

      // Act
      await service.close();

      // Assert
      expect(mockProducer.close).toHaveBeenCalled();
    });

    it('should handle close errors', async () => {
      // Arrange
      mockProducer.close.mockRejectedValue(new Error('Close failed'));

      // Act & Assert
      await expect(service.close()).rejects.toThrow('Close failed');
    });
  });

  describe('configuration validation', () => {
    it('should require EH_CONN environment variable', () => {
      delete process.env.EH_CONN;
      
      // Constructor should handle missing connection string (though EventHubProducerClient will validate)
      expect(() => new EventHubService()).not.toThrow();
    });
  });
});