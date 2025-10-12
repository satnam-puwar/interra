import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventHubService } from '../../src/services/event-hub.service.js';
import type { IncidentEvent, LocationEvent } from '../../src/types/events.js';

// Mock the EventHubProducerClient
vi.mock('@azure/event-hubs', () => ({
  EventHubProducerClient: vi.fn().mockImplementation(() => ({
    createBatch: vi.fn().mockResolvedValue({
      tryAdd: vi.fn().mockReturnValue(true),
      count: 1
    }),
    sendBatch: vi.fn().mockResolvedValue(undefined),
    getEventHubProperties: vi.fn().mockResolvedValue({}),
    close: vi.fn().mockResolvedValue(undefined)
  }))
}));

describe('EventHubService', () => {
  let eventHubService: EventHubService;
  let mockIncidentsProducer: any;
  let mockLocationsProducer: any;

  beforeEach(() => {
    // Set up environment variables
    process.env.EH_CONN = 'Endpoint=sb://test.servicebus.windows.net/;SharedAccessKeyName=test;SharedAccessKey=test';
    process.env.EH_INCIDENTS = 'incidents-eh';
    process.env.EH_LOCATIONS = 'locations-eh';

    eventHubService = new EventHubService();
    
    // Get references to mocked producers
    mockIncidentsProducer = (eventHubService as any)._incidentsProducer;
    mockLocationsProducer = (eventHubService as any)._locationsProducer;
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('Constructor', () => {
    it('should initialize with environment variables', () => {
      expect(eventHubService).toBeDefined();
      expect((eventHubService as any)._incidentsProducer).toBeDefined();
      expect((eventHubService as any)._locationsProducer).toBeDefined();
    });

    it('should use default event hub names when not provided', () => {
      delete process.env.EH_INCIDENTS;
      delete process.env.EH_LOCATIONS;

      const service = new EventHubService();
      expect((service as any)._incidentsProducer).toBeDefined();
      expect((service as any)._locationsProducer).toBeDefined();
    });
  });

  describe('publishIncident', () => {
    it('should publish incident event successfully', async () => {
      const incident: IncidentEvent = {
        tenantId: 'tenant-123',
        name: 'Test Incident',
        incidentId: 'incident-123',
        eventType: 'create',
        status: 'active',
        lat: 40.7128,
        lon: -74.0060,
        radiusMeters: 1000,
        incidentCreationTimestamp: '2023-01-01T00:00:00Z',
        metadata: { severity: 'high' }
      };

      const mockBatch = {
        tryAdd: vi.fn().mockReturnValue(true),
        count: 1
      };
      mockIncidentsProducer.createBatch.mockResolvedValue(mockBatch);
      mockIncidentsProducer.sendBatch.mockResolvedValue(undefined);

      await eventHubService.publishIncident(incident);

      expect(mockIncidentsProducer.createBatch).toHaveBeenCalled();
      expect(mockBatch.tryAdd).toHaveBeenCalledWith({
        body: incident,
        contentType: 'application/json'
      });
      expect(mockIncidentsProducer.sendBatch).toHaveBeenCalledWith(mockBatch);
    });

    it('should throw error when event cannot be added to batch', async () => {
      const incident: IncidentEvent = {
        tenantId: 'tenant-123',
        name: 'Test Incident',
        incidentId: 'incident-123',
        eventType: 'create',
        status: 'active',
        lat: 40.7128,
        lon: -74.0060,
        radiusMeters: 1000,
        incidentCreationTimestamp: '2023-01-01T00:00:00Z',
        metadata: { severity: 'high' }
      };

      const mockBatch = {
        tryAdd: vi.fn().mockReturnValue(false),
        count: 0
      };
      mockIncidentsProducer.createBatch.mockResolvedValue(mockBatch);

      await expect(eventHubService.publishIncident(incident)).rejects.toThrow(
        'Failed to add incident event to batch - event may be too large for the batch'
      );
    });

    it('should throw error when sendBatch fails', async () => {
      const incident: IncidentEvent = {
        tenantId: 'tenant-123',
        name: 'Test Incident',
        incidentId: 'incident-123',
        eventType: 'create',
        status: 'active',
        lat: 40.7128,
        lon: -74.0060,
        radiusMeters: 1000,
        incidentCreationTimestamp: '2023-01-01T00:00:00Z',
        metadata: { severity: 'high' }
      };

      const mockBatch = {
        tryAdd: vi.fn().mockReturnValue(true),
        count: 1
      };
      mockIncidentsProducer.createBatch.mockResolvedValue(mockBatch);
      mockIncidentsProducer.sendBatch.mockRejectedValue(new Error('Send failed'));

      await expect(eventHubService.publishIncident(incident)).rejects.toThrow('Send failed');
    });
  });

  describe('publishLocation', () => {
    it('should publish location event successfully', async () => {
      const location: LocationEvent = {
        userId: 'user-123',
        lat: 40.7128,
        lon: -74.0060,
        timestamp: 1672531200000, // 2023-01-01T00:00:00Z as Unix timestamp
        metadata: { accuracy: 10 }
      };

      const mockBatch = {
        tryAdd: vi.fn().mockReturnValue(true),
        count: 1
      };
      mockLocationsProducer.createBatch.mockResolvedValue(mockBatch);
      mockLocationsProducer.sendBatch.mockResolvedValue(undefined);

      await eventHubService.publishLocation(location);

      expect(mockLocationsProducer.createBatch).toHaveBeenCalled();
      expect(mockBatch.tryAdd).toHaveBeenCalledWith({
        body: location,
        contentType: 'application/json'
      });
      expect(mockLocationsProducer.sendBatch).toHaveBeenCalledWith(mockBatch);
    });

    it('should throw error when event cannot be added to batch', async () => {
      const location: LocationEvent = {
        userId: 'user-123',
        lat: 40.7128,
        lon: -74.0060,
        timestamp: 1672531200000, // 2023-01-01T00:00:00Z as Unix timestamp
        metadata: { accuracy: 10 }
      };

      const mockBatch = {
        tryAdd: vi.fn().mockReturnValue(false),
        count: 0
      };
      mockLocationsProducer.createBatch.mockResolvedValue(mockBatch);

      await expect(eventHubService.publishLocation(location)).rejects.toThrow(
        'Failed to add location event to batch - event may be too large for the batch'
      );
    });

    it('should throw error when batch is empty', async () => {
      const location: LocationEvent = {
        userId: 'user-123',
        lat: 40.7128,
        lon: -74.0060,
        timestamp: 1672531200000, // 2023-01-01T00:00:00Z as Unix timestamp
        metadata: { accuracy: 10 }
      };

      const mockBatch = {
        tryAdd: vi.fn().mockReturnValue(true),
        count: 0
      };
      mockLocationsProducer.createBatch.mockResolvedValue(mockBatch);

      await expect(eventHubService.publishLocation(location)).rejects.toThrow(
        'Cannot send empty batch - no events were added'
      );
    });

    it('should throw error when sendBatch fails', async () => {
      const location: LocationEvent = {
        userId: 'user-123',
        lat: 40.7128,
        lon: -74.0060,
        timestamp: 1672531200000, // 2023-01-01T00:00:00Z as Unix timestamp
        metadata: { accuracy: 10 }
      };

      const mockBatch = {
        tryAdd: vi.fn().mockReturnValue(true),
        count: 1
      };
      mockLocationsProducer.createBatch.mockResolvedValue(mockBatch);
      mockLocationsProducer.sendBatch.mockRejectedValue(new Error('Send failed'));

      await expect(eventHubService.publishLocation(location)).rejects.toThrow('Send failed');
    });
  });

  describe('healthCheck', () => {
    it('should perform health check successfully', async () => {
      mockIncidentsProducer.getEventHubProperties.mockResolvedValue({});
      mockLocationsProducer.getEventHubProperties.mockResolvedValue({});

      await eventHubService.healthCheck();

      expect(mockIncidentsProducer.getEventHubProperties).toHaveBeenCalled();
      expect(mockLocationsProducer.getEventHubProperties).toHaveBeenCalled();
    });

    it('should throw error when incidents producer health check fails', async () => {
      const error = new Error('Incidents producer failed');
      mockIncidentsProducer.getEventHubProperties.mockRejectedValue(error);
      mockLocationsProducer.getEventHubProperties.mockResolvedValue({});

      await expect(eventHubService.healthCheck()).rejects.toThrow(
        'Event Hub connectivity failed: Incidents producer failed'
      );
    });

    it('should throw error when locations producer health check fails', async () => {
      const error = new Error('Locations producer failed');
      mockIncidentsProducer.getEventHubProperties.mockResolvedValue({});
      mockLocationsProducer.getEventHubProperties.mockRejectedValue(error);

      await expect(eventHubService.healthCheck()).rejects.toThrow(
        'Event Hub connectivity failed: Locations producer failed'
      );
    });

    it('should handle non-Error objects in health check', async () => {
      mockIncidentsProducer.getEventHubProperties.mockResolvedValue({});
      mockLocationsProducer.getEventHubProperties.mockRejectedValue('String error');

      await expect(eventHubService.healthCheck()).rejects.toThrow(
        'Event Hub connectivity failed: Unknown error'
      );
    });

    it('should handle null/undefined errors in health check', async () => {
      mockIncidentsProducer.getEventHubProperties.mockResolvedValue({});
      mockLocationsProducer.getEventHubProperties.mockRejectedValue(null);

      await expect(eventHubService.healthCheck()).rejects.toThrow(
        'Event Hub connectivity failed: Unknown error'
      );
    });
  });

  describe('close', () => {
    it('should close both producers successfully', async () => {
      mockIncidentsProducer.close.mockResolvedValue(undefined);
      mockLocationsProducer.close.mockResolvedValue(undefined);

      await eventHubService.close();

      expect(mockIncidentsProducer.close).toHaveBeenCalled();
      expect(mockLocationsProducer.close).toHaveBeenCalled();
    });

    it('should handle errors when closing producers', async () => {
      mockIncidentsProducer.close.mockRejectedValue(new Error('Close failed'));
      mockLocationsProducer.close.mockResolvedValue(undefined);

      await expect(eventHubService.close()).rejects.toThrow('Close failed');
    });
  });

  describe('Event Content Types', () => {
    it('should use correct content type for incident events', async () => {
      const incident: IncidentEvent = {
        tenantId: 'tenant-123',
        name: 'Test Incident',
        incidentId: 'incident-123',
        eventType: 'create',
        status: 'active',
        lat: 40.7128,
        lon: -74.0060,
        radiusMeters: 1000,
        incidentCreationTimestamp: '2023-01-01T00:00:00Z',
        metadata: { severity: 'high' }
      };

      const mockBatch = {
        tryAdd: vi.fn().mockReturnValue(true),
        count: 1
      };
      mockIncidentsProducer.createBatch.mockResolvedValue(mockBatch);
      mockIncidentsProducer.sendBatch.mockResolvedValue(undefined);

      await eventHubService.publishIncident(incident);

      expect(mockBatch.tryAdd).toHaveBeenCalledWith({
        body: incident,
        contentType: 'application/json'
      });
    });

    it('should use correct content type for location events', async () => {
      const location: LocationEvent = {
        userId: 'user-123',
        lat: 40.7128,
        lon: -74.0060,
        timestamp: 1672531200000, // 2023-01-01T00:00:00Z as Unix timestamp
        metadata: { accuracy: 10 }
      };

      const mockBatch = {
        tryAdd: vi.fn().mockReturnValue(true),
        count: 1
      };
      mockLocationsProducer.createBatch.mockResolvedValue(mockBatch);
      mockLocationsProducer.sendBatch.mockResolvedValue(undefined);

      await eventHubService.publishLocation(location);

      expect(mockBatch.tryAdd).toHaveBeenCalledWith({
        body: location,
        contentType: 'application/json'
      });
    });
  });
});
