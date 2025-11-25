import type { EventLog, PaginatedResult } from '@domain/entities/event-log.entity';
import type { IPIIHandler } from '@domain/interfaces/pii-handler.interface';
import type { IEventLogRepository } from '@domain/repositories/event-log.repo';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import type { Ctx } from '@intterra/event-log';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  buildMockedContext,
  createMockAuthorizationService,
  createMockEventLogRepository,
  createMockPiiHandler,
  createMockPrincipal,
} from 'tests/fixtures';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SearchEvents, type Deps, type Request } from './search-events.use-case';
import { SERVICE_NAME } from '@src/service-name';

describe('SearchEvents Use Case', () => {
  let useCase: SearchEvents;
  let mockEventLogRepository: MockedObject<IEventLogRepository>;
  let mockAuthorizationService: MockedObject<IAuthorizationService>;
  let mockPIIHandler: MockedObject<IPIIHandler>;
  let mockCtx: Ctx;
  let mockPrincipal: Principal;

  const testUserId = new UUID('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11');
  const testTenantId = new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479');
  const anotherTenantId = new UUID('e47ac10b-58cc-4372-a567-0e02b2c3d480');

  beforeEach(() => {
    vi.clearAllMocks();

    mockEventLogRepository = createMockEventLogRepository();
    mockAuthorizationService = createMockAuthorizationService();
    mockPIIHandler = createMockPiiHandler();

    mockPrincipal = createMockPrincipal({
      userId: testUserId,
      tenantId: testTenantId,
    });

    mockCtx = buildMockedContext({
      principal: mockPrincipal,
      resolvedTenantId: testTenantId,
    });

    const deps: Deps = {
      eventLogRepository: mockEventLogRepository,
      authorizationService: mockAuthorizationService,
      piiHandler: mockPIIHandler,
    };

    useCase = new SearchEvents(deps);
  });

  describe('Basic Search Functionality', () => {
    const validRequest: Request = {
      criteria: {
        tenantId: testTenantId,
        limit: 100,
        sortOrder: 'desc',
      },
      piiLevel: 'masked',
    };

    it('should enforce authorization before retrieving events', async () => {
      const mockResult: PaginatedResult<EventLog> = {
        data: [],
        pagination: { limit: 100, hasMore: false },
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.findMany.mockResolvedValue(mockResult);

      await useCase.handle(mockCtx, validRequest);

      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledWith(
        mockPrincipal,
        'read',
        expect.objectContaining({
          kind: 'event-log',
          uri: expect.stringContaining('event/*'),
          tenant: testTenantId,
          service: SERVICE_NAME,
        }),
        'fine',
      );
    });

    it('should retrieve events with correct criteria', async () => {
      const mockEvents: EventLog[] = [
        {
          id: new UUID(),
          userId: testUserId,
          tenantId: testTenantId,
          service: 'identity-svc',
          eventType: 'user.login',
          eventData: { success: true },
          occurredAt: new Date('2024-01-01T12:00:00Z'),
          createdAt: new Date(),
          createdBy: 'system',
        },
        {
          id: new UUID(),
          userId: testUserId,
          tenantId: testTenantId,
          service: 'identity-svc',
          eventType: 'user.logout',
          eventData: { success: true },
          occurredAt: new Date('2024-01-01T13:00:00Z'),
          createdAt: new Date(),
          createdBy: 'system',
        },
      ];

      const mockResult: PaginatedResult<EventLog> = {
        data: mockEvents,
        pagination: { limit: 100, hasMore: false, totalCount: 2 },
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.findMany.mockResolvedValue(mockResult);

      const result = await useCase.handle(mockCtx, validRequest);

      expect(mockEventLogRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: testTenantId,
          limit: 100,
          sortOrder: 'desc',
        }),
        testTenantId,
      );

      expect(result.result.data).toHaveLength(2);
      expect(result.result.pagination.totalCount).toBe(2);
    });

    it('should use resolved tenant ID from context', async () => {
      const mockResult: PaginatedResult<EventLog> = {
        data: [],
        pagination: { limit: 100, hasMore: false },
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.findMany.mockResolvedValue(mockResult);

      // Use a different tenant in the criteria than the resolved tenant
      const requestWithDifferentTenant: Request = {
        criteria: {
          tenantId: anotherTenantId,
          limit: 100,
          sortOrder: 'desc',
        },
        piiLevel: 'masked',
      };

      await useCase.handle(mockCtx, requestWithDifferentTenant);

      // Should use resolved tenant ID from context, not the one in criteria
      expect(mockEventLogRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: testTenantId,
        }),
        testTenantId,
      );
    });

    it('should return empty result when no events found', async () => {
      const mockResult: PaginatedResult<EventLog> = {
        data: [],
        pagination: { limit: 100, hasMore: false, totalCount: 0 },
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.findMany.mockResolvedValue(mockResult);

      const result = await useCase.handle(mockCtx, validRequest);

      expect(result.result.data).toHaveLength(0);
      expect(result.result.pagination.totalCount).toBe(0);
      expect(result.result.pagination.hasMore).toBe(false);
    });
  });

  describe('Search Criteria Variations', () => {
    it('should handle search with userId filter', async () => {
      const requestWithUserId: Request = {
        criteria: {
          tenantId: testTenantId,
          userId: testUserId,
          limit: 50,
          sortOrder: 'asc',
        },
        piiLevel: 'masked',
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.findMany.mockResolvedValue({
        data: [],
        pagination: { limit: 50, hasMore: false },
      });

      await useCase.handle(mockCtx, requestWithUserId);

      expect(mockEventLogRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: testUserId,
        }),
        testTenantId,
      );
    });

    it('should handle search with service filter', async () => {
      const requestWithService: Request = {
        criteria: {
          tenantId: testTenantId,
          service: 'identity-svc',
          limit: 100,
          sortOrder: 'desc',
        },
        piiLevel: 'masked',
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.findMany.mockResolvedValue({
        data: [],
        pagination: { limit: 100, hasMore: false },
      });

      await useCase.handle(mockCtx, requestWithService);

      expect(mockEventLogRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          service: 'identity-svc',
        }),
        testTenantId,
      );
    });

    it('should handle search with eventType filter', async () => {
      const requestWithEventType: Request = {
        criteria: {
          tenantId: testTenantId,
          eventType: 'user.login',
          limit: 100,
          sortOrder: 'desc',
        },
        piiLevel: 'masked',
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.findMany.mockResolvedValue({
        data: [],
        pagination: { limit: 100, hasMore: false },
      });

      await useCase.handle(mockCtx, requestWithEventType);

      expect(mockEventLogRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'user.login',
        }),
        testTenantId,
      );
    });

    it('should handle search with date range filters', async () => {
      const fromDate = new Date('2024-01-01T00:00:00Z');
      const toDate = new Date('2024-01-31T23:59:59Z');

      const requestWithDateRange: Request = {
        criteria: {
          tenantId: testTenantId,
          fromDate,
          toDate,
          limit: 100,
          sortOrder: 'desc',
        },
        piiLevel: 'masked',
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.findMany.mockResolvedValue({
        data: [],
        pagination: { limit: 100, hasMore: false },
      });

      await useCase.handle(mockCtx, requestWithDateRange);

      expect(mockEventLogRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          fromDate,
          toDate,
        }),
        testTenantId,
      );
    });

    it('should handle search with correlationId filter', async () => {
      const requestWithCorrelationId: Request = {
        criteria: {
          tenantId: testTenantId,
          correlationId: '123e4567-e89b-12d3-a456-426614174000',
          limit: 100,
          sortOrder: 'desc',
        },
        piiLevel: 'masked',
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.findMany.mockResolvedValue({
        data: [],
        pagination: { limit: 100, hasMore: false },
      });

      await useCase.handle(mockCtx, requestWithCorrelationId);

      expect(mockEventLogRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          correlationId: '123e4567-e89b-12d3-a456-426614174000',
        }),
        testTenantId,
      );
    });

    it('should handle search with cursor for pagination', async () => {
      const requestWithCursor: Request = {
        criteria: {
          tenantId: testTenantId,
          cursor: 'eyJpZCI6Imxhc3QtZXZlbnQtaWQifQ==',
          limit: 50,
          sortOrder: 'desc',
        },
        piiLevel: 'masked',
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.findMany.mockResolvedValue({
        data: [],
        pagination: { limit: 50, hasMore: true, nextCursor: 'eyJpZCI6Im5leHQtZXZlbnQtaWQifQ==' },
      });

      const result = await useCase.handle(mockCtx, requestWithCursor);

      expect(mockEventLogRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          cursor: 'eyJpZCI6Imxhc3QtZXZlbnQtaWQifQ==',
        }),
        testTenantId,
      );

      expect(result.result.pagination.hasMore).toBe(true);
      expect(result.result.pagination.nextCursor).toBeDefined();
    });
  });

  describe('PII Handling', () => {
    const mockEvent: EventLog = {
      id: new UUID(),
      userId: testUserId,
      tenantId: testTenantId,
      service: 'identity-svc',
      eventType: 'user.update',
      eventData: {
        email: 'user@example.com',
        phone: '+1234567890',
        ssn: '123-45-6789',
      },
      occurredAt: new Date(),
      createdAt: new Date(),
      createdBy: 'system',
    };

    it('should apply masked PII handling', async () => {
      const request: Request = {
        criteria: {
          tenantId: testTenantId,
          limit: 100,
          sortOrder: 'desc',
        },
        piiLevel: 'masked',
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.findMany.mockResolvedValue({
        data: [mockEvent],
        pagination: { limit: 100, hasMore: false },
      });

      const maskedEvent = {
        ...mockEvent,
        eventData: {
          email: 'u***@e*****e.com',
          phone: '+***-***-7890',
          ssn: '***-**-6789',
        },
      };

      mockPIIHandler.applyPIIHandling.mockReturnValue(maskedEvent);

      const result = await useCase.handle(mockCtx, request);

      expect(mockPIIHandler.applyPIIHandling).toHaveBeenCalledWith(mockEvent, 'masked');
      expect(result.result.data[0].eventData).toEqual(maskedEvent.eventData);
    });

    it('should apply partial PII handling', async () => {
      const request: Request = {
        criteria: {
          tenantId: testTenantId,
          limit: 100,
          sortOrder: 'desc',
        },
        piiLevel: 'partial',
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.findMany.mockResolvedValue({
        data: [mockEvent],
        pagination: { limit: 100, hasMore: false },
      });

      const partialEvent = {
        ...mockEvent,
        eventData: {
          email: 'user@example.com',
          phone: '+***-***-7890',
          ssn: '***-**-6789',
        },
      };

      mockPIIHandler.applyPIIHandling.mockReturnValue(partialEvent);

      const result = await useCase.handle(mockCtx, request);

      expect(mockPIIHandler.applyPIIHandling).toHaveBeenCalledWith(mockEvent, 'partial');
      expect(result.result.data[0].eventData).toEqual(partialEvent.eventData);
    });

    it('should apply decrypted PII handling', async () => {
      const request: Request = {
        criteria: {
          tenantId: testTenantId,
          limit: 100,
          sortOrder: 'desc',
        },
        piiLevel: 'decrypted',
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.findMany.mockResolvedValue({
        data: [mockEvent],
        pagination: { limit: 100, hasMore: false },
      });

      mockPIIHandler.applyPIIHandling.mockReturnValue(mockEvent);

      const result = await useCase.handle(mockCtx, request);

      expect(mockPIIHandler.applyPIIHandling).toHaveBeenCalledWith(mockEvent, 'decrypted');
      expect(result.result.data[0].eventData).toEqual(mockEvent.eventData);
    });

    it('should apply PII handling to all events in result', async () => {
      const mockEvents: EventLog[] = [
        mockEvent,
        {
          ...mockEvent,
          id: new UUID(),
          eventType: 'user.create',
        },
        {
          ...mockEvent,
          id: new UUID(),
          eventType: 'user.delete',
        },
      ];

      const request: Request = {
        criteria: {
          tenantId: testTenantId,
          limit: 100,
          sortOrder: 'desc',
        },
        piiLevel: 'masked',
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.findMany.mockResolvedValue({
        data: mockEvents,
        pagination: { limit: 100, hasMore: false },
      });

      mockPIIHandler.applyPIIHandling.mockImplementation((event, _level) => event);

      await useCase.handle(mockCtx, request);

      expect(mockPIIHandler.applyPIIHandling).toHaveBeenCalledTimes(3);
      mockEvents.forEach(event => {
        expect(mockPIIHandler.applyPIIHandling).toHaveBeenCalledWith(event, 'masked');
      });
    });
  });

  describe('Authorization', () => {
    const validRequest: Request = {
      criteria: {
        tenantId: testTenantId,
        limit: 100,
        sortOrder: 'desc',
      },
      piiLevel: 'masked',
    };

    it('should throw error when authorization fails', async () => {
      mockAuthorizationService.enforceOrThrow.mockRejectedValue(new Error('Forbidden'));

      await expect(useCase.handle(mockCtx, validRequest)).rejects.toThrow('Forbidden');

      // Should not fetch events when authorization fails
      expect(mockEventLogRepository.findMany).not.toHaveBeenCalled();
    });

    it('should authorize with correct resource details', async () => {
      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.findMany.mockResolvedValue({
        data: [],
        pagination: { limit: 100, hasMore: false },
      });

      await useCase.handle(mockCtx, validRequest);

      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledWith(
        mockPrincipal,
        'read',
        expect.objectContaining({
          kind: 'event-log',
          uri: `tenant/${testTenantId.attributes.value}/event/*`,
          tenant: testTenantId,
          service: SERVICE_NAME,
        }),
        'fine',
      );
    });
  });

  describe('Error Handling', () => {
    const validRequest: Request = {
      criteria: {
        tenantId: testTenantId,
        limit: 100,
        sortOrder: 'desc',
      },
      piiLevel: 'masked',
    };

    it('should propagate repository errors', async () => {
      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.findMany.mockRejectedValue(new Error('Database connection failed'));

      await expect(useCase.handle(mockCtx, validRequest)).rejects.toThrow('Database connection failed');
    });

    it('should propagate PII handler errors', async () => {
      const mockEvent: EventLog = {
        id: new UUID(),
        userId: testUserId,
        tenantId: testTenantId,
        service: 'identity-svc',
        eventType: 'user.login',
        eventData: {},
        occurredAt: new Date(),
        createdAt: new Date(),
        createdBy: 'system',
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.findMany.mockResolvedValue({
        data: [mockEvent],
        pagination: { limit: 100, hasMore: false },
      });

      mockPIIHandler.applyPIIHandling.mockImplementation(() => {
        throw new Error('PII handling failed');
      });

      await expect(useCase.handle(mockCtx, validRequest)).rejects.toThrow('PII handling failed');
    });
  });

  describe('Pagination', () => {
    it('should handle first page of results', async () => {
      const request: Request = {
        criteria: {
          tenantId: testTenantId,
          limit: 10,
          sortOrder: 'desc',
        },
        piiLevel: 'masked',
      };

      const mockEvents: EventLog[] = Array.from({ length: 10 }, (_, i) => ({
        id: new UUID(),
        userId: testUserId,
        tenantId: testTenantId,
        service: 'identity-svc',
        eventType: 'test.event',
        eventData: { index: i },
        occurredAt: new Date(),
        createdAt: new Date(),
        createdBy: 'system',
      }));

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.findMany.mockResolvedValue({
        data: mockEvents,
        pagination: { limit: 10, hasMore: true, nextCursor: 'cursor-page-2', totalCount: 25 },
      });

      const result = await useCase.handle(mockCtx, request);

      expect(result.result.data).toHaveLength(10);
      expect(result.result.pagination.hasMore).toBe(true);
      expect(result.result.pagination.nextCursor).toBe('cursor-page-2');
      expect(result.result.pagination.totalCount).toBe(25);
    });

    it('should handle last page of results', async () => {
      const request: Request = {
        criteria: {
          tenantId: testTenantId,
          cursor: 'cursor-page-3',
          limit: 10,
          sortOrder: 'desc',
        },
        piiLevel: 'masked',
      };

      const mockEvents: EventLog[] = Array.from({ length: 5 }, (_, i) => ({
        id: new UUID(),
        userId: testUserId,
        tenantId: testTenantId,
        service: 'identity-svc',
        eventType: 'test.event',
        eventData: { index: i },
        occurredAt: new Date(),
        createdAt: new Date(),
        createdBy: 'system',
      }));

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventLogRepository.findMany.mockResolvedValue({
        data: mockEvents,
        pagination: { limit: 10, hasMore: false, totalCount: 25 },
      });

      const result = await useCase.handle(mockCtx, request);

      expect(result.result.data).toHaveLength(5);
      expect(result.result.pagination.hasMore).toBe(false);
      expect(result.result.pagination.nextCursor).toBeUndefined();
    });
  });
});
