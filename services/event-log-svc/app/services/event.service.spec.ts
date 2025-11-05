import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { MockedObject } from 'vitest';
import { EventService } from './event.service';
import type { IEventLogRepository } from '@domain/repositories/event-log.repo';
import type { EventLogAuthorizationClient } from '@infrastructure/authorization/authorization-client';
import type { Principal } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('EventService', () => {
  let service: EventService;
  let mockRepository: MockedObject<IEventLogRepository>;
  let mockAuthClient: MockedObject<EventLogAuthorizationClient>;

  const mockPrincipal: Principal = {
    authenticated: true,
    userId: new UUID(),
    tenantId: new UUID(),
  };

  beforeEach(() => {
    mockRepository = {
      create: vi.fn(),
      findById: vi.fn(),
      findMany: vi.fn(),
      aggregate: vi.fn(),
    };

    mockAuthClient = {
      enforceEventRead: vi.fn(),
      enforceEventCreate: vi.fn(),
      enforceEventTypeManagement: vi.fn(),
      enforceAggregateAccess: vi.fn(),
    } as unknown as MockedObject<EventLogAuthorizationClient>;

    service = new EventService(mockRepository, mockAuthClient);
  });

  describe('getEvents', () => {
    it('should enforce authorization before retrieving events', async () => {
      const criteria = {
        tenantId: mockPrincipal.tenantId.attributes.value,
        limit: 100,
        sortOrder: 'desc' as const,
      };

      mockRepository.findMany.mockResolvedValue({
        data: [],
        pagination: { limit: 100, hasMore: false },
      });

      await service.getEvents(criteria, mockPrincipal);

      expect(mockAuthClient.enforceEventRead).toHaveBeenCalledWith(
        mockPrincipal,
        undefined,
        mockPrincipal.tenantId,
      );
    });

    it('should use resolved tenant ID in criteria', async () => {
      const criteria = {
        tenantId: mockPrincipal.tenantId.attributes.value,
        limit: 100,
        sortOrder: 'desc' as const,
      };

      mockRepository.findMany.mockResolvedValue({
        data: [],
        pagination: { limit: 100, hasMore: false },
      });

      // Simulate passing a different tenant ID for resolution
      const anotherTenantId = new UUID();

      await service.getEvents(criteria, mockPrincipal, anotherTenantId);

      expect(mockRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: anotherTenantId.attributes.value,
        }),
        anotherTenantId,
      );
    });
  });

  describe('getEventById', () => {
    it('should enforce fine-grained authorization for specific event', async () => {
      const eventLogId = 'test-event-id';

      mockRepository.findById.mockResolvedValue(null);

      await service.getEventById(eventLogId, mockPrincipal);

      expect(mockAuthClient.enforceEventRead).toHaveBeenCalledWith(
        mockPrincipal,
        eventLogId,
        mockPrincipal.tenantId,
      );
    });

    it('should return null when event not found', async () => {
      mockRepository.findById.mockResolvedValue(null);

      const result = await service.getEventById('nonexistent-id', mockPrincipal);

      expect(result).toBeNull();
    });
  });

  describe('getAggregations', () => {
    it('should enforce aggregate access authorization', async () => {
      const criteria = {
        tenantId: mockPrincipal.tenantId.attributes.value,
        aggregationType: 'daily_counts' as const,
        fromDate: new Date(),
        toDate: new Date(),
      };

      mockRepository.aggregate.mockResolvedValue({
        aggregationType: 'daily_counts',
        period: { from: new Date(), to: new Date() },
        results: [],
        summary: { totalEvents: 0 },
      });

      await service.getAggregations(criteria, mockPrincipal);

      expect(mockAuthClient.enforceAggregateAccess).toHaveBeenCalledWith(
        mockPrincipal,
        mockPrincipal.tenantId,
      );
    });
  });

  describe('createEventLog', () => {
    it('should use principal tenant for event creation', async () => {
      const request = {
        userId: mockPrincipal.userId.attributes.value,
        tenantId: mockPrincipal.tenantId.attributes.value,
        service: 'test-service',
        eventType: 'test.event',
        eventData: {},
        occurredAt: new Date(),
        createdBy: 'test-service',
      };

      const mockEvent = {
        ...request,
        id: 'created-event-id',
        createdAt: new Date(),
      };

      mockRepository.create.mockResolvedValue(mockEvent);

      await service.createEventLog(request, mockPrincipal);

      expect(mockRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: mockPrincipal.tenantId.attributes.value, // Should use principal's tenant
        }),
      );
    });
  });
});
