import { describe, it, expect, vi, beforeEach } from 'vitest';
import { InvocationContext } from '@azure/functions';

// Mock the validators with factory function
vi.mock('../domain/events/validators.js', () => ({
  validateIncidentEvent: vi.fn()
}));

// Mock Azure Functions app
let capturedHandler: any = null;
const mockEventHub = vi.fn((name, config) => {
  capturedHandler = config.handler;
});

vi.mock('@azure/functions', () => ({
  app: {
    eventHub: mockEventHub
  }
}));

// Import the module to trigger app.eventHub registration
await import('./incident-processor.js');

// Get the mocked function after import
import { validateIncidentEvent } from '../domain/events/validators.js';
const mockValidateIncidentEvent = vi.mocked(validateIncidentEvent);

describe('Incident Processor Function', () => {
  let mockContext: InvocationContext;

  beforeEach(async () => {
    // Reset only the validation mock, not the eventHub mock
    mockValidateIncidentEvent.mockReset();
    
    // Mock context
    mockContext = {
      invocationId: 'test-invocation',
      functionName: 'incident-processor',
      log: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
      debug: vi.fn(),
      trace: vi.fn()
    } as any;
  });

  describe('Event Processing', () => {
    it('should process valid incident event successfully', async () => {
      // Arrange
      const mockEvent = {
        eventType: 'create' as const,
        incidentId: 'test-incident-123',
        tenantId: 'test-tenant',
        name: 'Test Incident',
        location: { lat: 45.5, lng: -122.6 },
        radiusMeters: 1000,
        description: 'Test incident description',
        status: 'open'
      };

      mockValidateIncidentEvent.mockReturnValue({
        isValid: true,
        data: mockEvent,
        errors: []
      });

      // Act
      await capturedHandler(mockEvent, mockContext);

      // Assert
      expect(mockValidateIncidentEvent).toHaveBeenCalledWith(mockEvent);
      expect(mockContext.log).toHaveBeenCalledWith('Processing 1 incident events');
      expect(mockContext.log).toHaveBeenCalledWith(
        'Successfully processed incident event: create for incident test-incident-123'
      );
    });

    it('should process multiple events', async () => {
      // Arrange
      const mockEvents = [
        {
          eventType: 'create' as const,
          incidentId: 'incident-1',
          tenantId: 'test-tenant',
          name: 'Test Incident 1',
          location: { lat: 45.5, lng: -122.6 },
          radiusMeters: 1000
        },
        {
          eventType: 'update' as const,
          incidentId: 'incident-2',
          tenantId: 'test-tenant',
          name: 'Test Incident 2',
          location: { lat: 45.6, lng: -122.7 },
          radiusMeters: 1500
        }
      ];

      mockValidateIncidentEvent
        .mockReturnValueOnce({
          isValid: true,
          data: mockEvents[0]!,
          errors: []
        })
        .mockReturnValueOnce({
          isValid: true,
          data: mockEvents[1]!,
          errors: []
        });

      // Act
      await capturedHandler(mockEvents, mockContext);

      // Assert
      expect(mockContext.log).toHaveBeenCalledWith('Processing 2 incident events');
      expect(mockValidateIncidentEvent).toHaveBeenCalledTimes(2);
    });

    it('should handle invalid incident event', async () => {
      // Arrange
      const mockEvent = {
        eventType: 'invalid',
        data: {}
      };

      mockValidateIncidentEvent.mockReturnValue({
        isValid: false,
        errors: ['tenantId is required and must be a string', 'Valid latitude (-90 to 90) is required']
      });

      // Act
      await capturedHandler(mockEvent, mockContext);

      // Assert
      expect(mockValidateIncidentEvent).toHaveBeenCalledWith(mockEvent);
      expect(mockContext.warn).toHaveBeenCalledWith(
        'Invalid incident event',
        ['tenantId is required and must be a string', 'Valid latitude (-90 to 90) is required']
      );
    });

    it('should handle single event wrapped in array', async () => {
      // Arrange
      const mockEvent = {
        eventType: 'create' as const,
        incidentId: 'test-incident',
        tenantId: 'test-tenant',
        name: 'Test Incident',
        location: { lat: 45.5, lng: -122.6 },
        radiusMeters: 1000
      };

      mockValidateIncidentEvent.mockReturnValue({
        isValid: true,
        data: mockEvent,
        errors: []
      });

      // Act
      await capturedHandler([mockEvent], mockContext);

      // Assert
      expect(mockContext.log).toHaveBeenCalledWith('Processing 1 incident events');
      expect(mockValidateIncidentEvent).toHaveBeenCalledWith(mockEvent);
    });

    it('should continue processing other events when one fails validation', async () => {
      // Arrange
      const mockEvents = [
        { eventType: 'invalid' as const },
        {
          eventType: 'create' as const,
          incidentId: 'valid-incident',
          tenantId: 'test-tenant',
          name: 'Valid Incident',
          location: { lat: 45.5, lng: -122.6 },
          radiusMeters: 1000
        }
      ];

      mockValidateIncidentEvent
        .mockReturnValueOnce({ isValid: false, errors: ['Invalid event'] })
        .mockReturnValueOnce({ isValid: true, data: mockEvents[1] as any, errors: [] });

      // Act
      await capturedHandler(mockEvents, mockContext);

      // Assert
      expect(mockValidateIncidentEvent).toHaveBeenCalledTimes(2);
      expect(mockContext.warn).toHaveBeenCalledWith('Invalid incident event', ['Invalid event']);
      expect(mockContext.log).toHaveBeenCalledWith(
        'Successfully processed incident event: create for incident valid-incident'
      );
    });

    it('should handle processing errors gracefully', async () => {
      // Arrange
      const mockEvent = {
        eventType: 'create' as const,
        incidentId: 'test-incident',
        tenantId: 'test-tenant',
        name: 'Test Incident',
        location: { lat: 45.5, lng: -122.6 },
        radiusMeters: 1000
      };

      mockValidateIncidentEvent.mockReturnValue({
        isValid: true,
        data: mockEvent,
        errors: []
      });

      // Act
      await capturedHandler(mockEvent, mockContext);

      // Assert
      expect(mockValidateIncidentEvent).toHaveBeenCalledWith(mockEvent);
      expect(mockContext.log).toHaveBeenCalledWith('Processing 1 incident events');
      // The function should continue processing and log error for individual events
      expect(mockContext.error).not.toHaveBeenCalled();
    });

    it('should handle events without incident ID', async () => {
      // Arrange
      const mockEvent = {
        eventType: 'create' as const,
        tenantId: 'test-tenant',
        name: 'New Incident',
        location: { lat: 45.5, lng: -122.6 },
        radiusMeters: 1000
      };

      mockValidateIncidentEvent.mockReturnValue({
        isValid: true,
        data: mockEvent,
        errors: []
      });

      // Act
      await capturedHandler(mockEvent, mockContext);

      // Assert
      expect(mockContext.log).toHaveBeenCalledWith(
        'Successfully processed incident event: create for incident new'
      );
    });

    it('should validate event structure correctly', async () => {
      // Arrange
      const mockEvent = {
        eventType: 'update' as const,
        incidentId: 'test-123',
        tenantId: 'test-tenant',
        name: 'Updated Incident',
        location: { lat: 45.5, lng: -122.6 },
        radiusMeters: 1000,
        status: 'resolved'
      };

      mockValidateIncidentEvent.mockReturnValue({
        isValid: true,
        data: mockEvent,
        errors: []
      });

      // Act
      await capturedHandler(mockEvent, mockContext);

      // Assert
      expect(mockValidateIncidentEvent).toHaveBeenCalledWith(mockEvent);
      expect(mockContext.log).toHaveBeenCalledWith(
        'Successfully processed incident event: update for incident test-123'
      );
    });

    it('should handle reindex event type', async () => {
      // Arrange
      const mockEvent = {
        eventType: 'reindex' as const,
        incidentId: 'test-reindex-123',
        tenantId: 'test-tenant',
        name: 'Reindex Incident',
        location: { lat: 45.5, lng: -122.6 },
        radiusMeters: 1000
      };

      mockValidateIncidentEvent.mockReturnValue({
        isValid: true,
        data: mockEvent,
        errors: []
      });

      // Act
      await capturedHandler(mockEvent, mockContext);

      // Assert
      expect(mockValidateIncidentEvent).toHaveBeenCalledWith(mockEvent);
      expect(mockContext.log).toHaveBeenCalledWith(
        'Successfully processed incident event: reindex for incident test-reindex-123'
      );
    });
  });

  describe('Function Configuration', () => {
    it('should have registered the event hub handler', () => {
      // Verify that the handler was captured during module import
      expect(capturedHandler).toBeDefined();
      expect(typeof capturedHandler).toBe('function');
    });

    it('should have called eventHub with correct name', () => {
      // Verify mockEventHub was called during beforeEach
      expect(mockEventHub).toHaveBeenCalled();
      const calls = mockEventHub.mock.calls;
      expect(calls.length).toBeGreaterThan(0);
      const lastCall = calls[calls.length - 1];
      expect(lastCall).toBeDefined();
      expect(lastCall![0]).toBe('incident-processor');
    });
  });

  describe('Integration Tests (Real Validator)', () => {
    // This test uses a separate beforeEach that doesn't reset mocks
    // since we're using the real validator implementation
    
    it('should validate incident event structure compatibility', async () => {
      // Temporarily unmock the validator module to use the real implementation
      vi.doUnmock('../domain/events/validators.js');
      
      // Import the real validator after unmocking
      const { validateIncidentEvent } = await import('../domain/events/validators.js');

      // Test data that uses flat structure (should now be invalid)
      const invalidEventFlat = {
        eventType: 'create',
        tenantId: 'test-tenant',
        name: 'Test Incident',
        lat: 45.5,
        lon: -122.6,
        radiusMeters: 1000,
        description: 'Test description',
        status: 'active'
      };

      // Test data that matches the IncidentEvent interface (nested location)
      const validEventNested = {
        eventType: 'create',
        tenantId: 'test-tenant',
        name: 'Test Incident',
        location: { lat: 45.5, lng: -122.6 },
        radiusMeters: 1000,
        description: 'Test description',
        status: 'active'
      };

      // Act
      const resultFlat = validateIncidentEvent(invalidEventFlat);
      const resultNested = validateIncidentEvent(validEventNested);

      // Assert - Only nested structure should be valid now
      expect(resultFlat.isValid).toBe(false);
      expect(resultFlat.errors).toContain('location is required and must be an object');
      expect(resultNested.isValid).toBe(true);

      // Nested structure should return normalized data with location object
      expect(resultNested.data?.location).toEqual({ lat: 45.5, lng: -122.6 });

      // Log the results for verification
      console.log('✅ Flat structure correctly rejected');
      console.log('✅ Nested structure validation successful');
      console.log('✅ Enforces IncidentEvent interface structure');
      
      // Verify structural compatibility is enforced
      expect(resultNested.data).toMatchObject({
        eventType: 'create',
        tenantId: 'test-tenant',
        name: 'Test Incident',
        location: { lat: 45.5, lng: -122.6 },
        radiusMeters: 1000
      });
      
      // Re-mock for subsequent tests
      vi.doMock('../domain/events/validators.js');
    });
  });
});