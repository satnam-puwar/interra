import type { EventType, PaginatedResult } from '@domain/entities/event-type.entity';
import { EventType as EventTypeEntity } from '@domain/entities/event-type.entity';
import type { IEventTypeRepository } from '@domain/repositories/event-type.repo';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { ForbiddenError } from '@intterra/errors';
import type { Ctx } from '@intterra/event-log';
import { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';
import {
  buildMockedContext,
  createMockAuthorizationService,
  createMockEventLogTypeRepository,
  createMockPrincipal,
} from 'tests/fixtures';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GetEventTypes, type Deps, type Request } from './get-event-types.use-case';

describe('GetEventTypes Use Case', () => {
  let useCase: GetEventTypes;
  let mockEventTypeRepository: MockedObject<IEventTypeRepository>;
  let mockAuthorizationService: MockedObject<IAuthorizationService>;
  let mockCtx: Ctx;
  let mockPrincipal: Principal;

  const testUserId = new UUID('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11');
  const testTenantId = new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479');

  beforeEach(() => {
    vi.clearAllMocks();

    mockEventTypeRepository = createMockEventLogTypeRepository();
    mockAuthorizationService = createMockAuthorizationService();

    mockPrincipal = createMockPrincipal({
      userId: testUserId,
      tenantId: testTenantId,
    });

    mockCtx = buildMockedContext({
      principal: mockPrincipal,
      resolvedTenantId: testTenantId,
    });

    const deps: Deps = {
      eventTypeRepository: mockEventTypeRepository,
      authorizationService: mockAuthorizationService,
    };

    useCase = new GetEventTypes(deps);
  });

  describe('Basic Query Functionality', () => {
    it('should enforce authorization before retrieving event types', async () => {
      const validRequest: Request = {
        criteria: {
          page: 1,
          pageSize: 10,
        },
      };

      const mockResult: PaginatedResult<EventType> = {
        items: [],
        total: 0,
        page: 1,
        pageSize: 10,
        totalPages: 0,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findMany.mockResolvedValue(mockResult);

      await useCase.handle(mockCtx, validRequest);

      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledWith(
        mockPrincipal,
        'read',
        expect.objectContaining({
          kind: 'event-type',
          uri: `tenant/${testTenantId.attributes.value}/event-type`,
          tenant: testTenantId,
          service: SERVICE_NAME,
        }),
        'fine',
      );
    });

    it('should retrieve event types with correct tenant scoping', async () => {
      const validRequest: Request = {
        criteria: {
          page: 1,
          pageSize: 10,
        },
      };

      const mockEventType = EventTypeEntity.create(
        {
          tenantId: testTenantId,
          service: 'identity-svc',
          eventType: 'user.login',
          description: 'User login event',
          schemaVersion: '1.0.0',
          jsonSchema: null,
          isActive: true,
        },
        {
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      const mockResult: PaginatedResult<EventType> = {
        items: [mockEventType],
        total: 1,
        page: 1,
        pageSize: 10,
        totalPages: 1,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findMany.mockResolvedValue(mockResult);

      const result = await useCase.handle(mockCtx, validRequest);

      expect(mockEventTypeRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: testTenantId,
        }),
        testTenantId,
      );
      expect(result.result).toEqual(mockResult);
    });

    it('should return paginated results correctly', async () => {
      const validRequest: Request = {
        criteria: {
          page: 2,
          pageSize: 20,
        },
      };

      const mockResult: PaginatedResult<EventType> = {
        items: [],
        total: 50,
        page: 2,
        pageSize: 20,
        totalPages: 3,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findMany.mockResolvedValue(mockResult);

      const result = await useCase.handle(mockCtx, validRequest);

      expect(result.result.page).toBe(2);
      expect(result.result.pageSize).toBe(20);
      expect(result.result.totalPages).toBe(3);
    });
  });

  describe('Filtering', () => {
    it('should apply service filter when provided', async () => {
      const validRequest: Request = {
        criteria: {
          service: 'identity-svc',
          page: 1,
          pageSize: 10,
        },
      };

      const mockResult: PaginatedResult<EventType> = {
        items: [],
        total: 0,
        page: 1,
        pageSize: 10,
        totalPages: 0,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findMany.mockResolvedValue(mockResult);

      await useCase.handle(mockCtx, validRequest);

      expect(mockEventTypeRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          service: 'identity-svc',
          tenantId: testTenantId,
        }),
        testTenantId,
      );
    });

    it('should apply eventType filter when provided', async () => {
      const validRequest: Request = {
        criteria: {
          eventType: 'user.login',
          page: 1,
          pageSize: 10,
        },
      };

      const mockResult: PaginatedResult<EventType> = {
        items: [],
        total: 0,
        page: 1,
        pageSize: 10,
        totalPages: 0,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findMany.mockResolvedValue(mockResult);

      await useCase.handle(mockCtx, validRequest);

      expect(mockEventTypeRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'user.login',
          tenantId: testTenantId,
        }),
        testTenantId,
      );
    });

    it('should apply isActive filter when provided', async () => {
      const validRequest: Request = {
        criteria: {
          isActive: true,
          page: 1,
          pageSize: 10,
        },
      };

      const mockResult: PaginatedResult<EventType> = {
        items: [],
        total: 0,
        page: 1,
        pageSize: 10,
        totalPages: 0,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findMany.mockResolvedValue(mockResult);

      await useCase.handle(mockCtx, validRequest);

      expect(mockEventTypeRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          isActive: true,
          tenantId: testTenantId,
        }),
        testTenantId,
      );
    });

    it('should apply multiple filters simultaneously', async () => {
      const validRequest: Request = {
        criteria: {
          service: 'identity-svc',
          eventType: 'user.login',
          isActive: true,
          page: 1,
          pageSize: 10,
        },
      };

      const mockResult: PaginatedResult<EventType> = {
        items: [],
        total: 0,
        page: 1,
        pageSize: 10,
        totalPages: 0,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findMany.mockResolvedValue(mockResult);

      await useCase.handle(mockCtx, validRequest);

      expect(mockEventTypeRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          service: 'identity-svc',
          eventType: 'user.login',
          isActive: true,
          tenantId: testTenantId,
        }),
        testTenantId,
      );
    });
  });

  describe('Authorization', () => {
    it('should throw ForbiddenError when authorization fails', async () => {
      const validRequest: Request = {
        criteria: {
          page: 1,
          pageSize: 10,
        },
      };

      mockAuthorizationService.enforceOrThrow.mockRejectedValue(
        new ForbiddenError('User not authorized to read event types'),
      );

      await expect(useCase.handle(mockCtx, validRequest)).rejects.toThrow(ForbiddenError);
      expect(mockEventTypeRepository.findMany).not.toHaveBeenCalled();
    });

    it('should not query repository if authorization fails', async () => {
      const validRequest: Request = {
        criteria: {
          page: 1,
          pageSize: 10,
        },
      };

      mockAuthorizationService.enforceOrThrow.mockRejectedValue(new ForbiddenError('Unauthorized'));

      await expect(useCase.handle(mockCtx, validRequest)).rejects.toThrow();
      expect(mockEventTypeRepository.findMany).not.toHaveBeenCalled();
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty result set', async () => {
      const validRequest: Request = {
        criteria: {
          page: 1,
          pageSize: 10,
        },
      };

      const mockResult: PaginatedResult<EventType> = {
        items: [],
        total: 0,
        page: 1,
        pageSize: 10,
        totalPages: 0,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findMany.mockResolvedValue(mockResult);

      const result = await useCase.handle(mockCtx, validRequest);

      expect(result.result.items).toHaveLength(0);
      expect(result.result.total).toBe(0);
    });

    it('should handle large page sizes', async () => {
      const validRequest: Request = {
        criteria: {
          page: 1,
          pageSize: 100,
        },
      };

      const mockResult: PaginatedResult<EventType> = {
        items: [],
        total: 0,
        page: 1,
        pageSize: 100,
        totalPages: 0,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findMany.mockResolvedValue(mockResult);

      await useCase.handle(mockCtx, validRequest);

      expect(mockEventTypeRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          pageSize: 100,
        }),
        testTenantId,
      );
    });

    it('should handle requests for pages beyond available data', async () => {
      const validRequest: Request = {
        criteria: {
          page: 100,
          pageSize: 10,
        },
      };

      const mockResult: PaginatedResult<EventType> = {
        items: [],
        total: 5,
        page: 100,
        pageSize: 10,
        totalPages: 1,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findMany.mockResolvedValue(mockResult);

      const result = await useCase.handle(mockCtx, validRequest);

      expect(result.result.items).toHaveLength(0);
      expect(result.result.page).toBe(100);
    });
  });

  describe('Tenant Isolation', () => {
    it('should only retrieve event types for the resolved tenant', async () => {
      const validRequest: Request = {
        criteria: {
          page: 1,
          pageSize: 10,
        },
      };

      const mockResult: PaginatedResult<EventType> = {
        items: [],
        total: 0,
        page: 1,
        pageSize: 10,
        totalPages: 0,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findMany.mockResolvedValue(mockResult);

      await useCase.handle(mockCtx, validRequest);

      // Verify tenant is always in the criteria
      const callArgs = mockEventTypeRepository.findMany.mock.calls[0];
      expect(callArgs[0]).toHaveProperty('tenantId', testTenantId);
      expect(callArgs[1]).toBe(testTenantId);
    });

    it('should override any tenantId in the request criteria', async () => {
      const differentTenantId = new UUID('e47ac10b-58cc-4372-a567-0e02b2c3d480');
      const requestWithWrongTenant: Request = {
        criteria: {
          tenantId: differentTenantId, // This should be overridden
          page: 1,
          pageSize: 10,
        },
      };

      const mockResult: PaginatedResult<EventType> = {
        items: [],
        total: 0,
        page: 1,
        pageSize: 10,
        totalPages: 0,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findMany.mockResolvedValue(mockResult);

      await useCase.handle(mockCtx, requestWithWrongTenant);

      // Should use resolved tenant, not the one from request
      expect(mockEventTypeRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: testTenantId,
        }),
        testTenantId,
      );
    });
  });
});
