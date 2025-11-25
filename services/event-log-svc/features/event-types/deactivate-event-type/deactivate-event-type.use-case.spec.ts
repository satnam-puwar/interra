import type { EventType } from '@domain/entities/event-type.entity';
import { EventType as EventTypeEntity } from '@domain/entities/event-type.entity';
import type { IEventTypeRepository } from '@domain/repositories/event-type.repo';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { ForbiddenError, NotFoundError } from '@intterra/errors';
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
import { DeactivateEventType, type Deps, type Request } from './deactivate-event-type.use-case';

describe('DeactivateEventType Use Case', () => {
  let useCase: DeactivateEventType;
  let mockEventTypeRepository: MockedObject<IEventTypeRepository>;
  let mockAuthorizationService: MockedObject<IAuthorizationService>;
  let mockCtx: Ctx;
  let mockPrincipal: Principal;

  const testUserId = new UUID('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11');
  const testTenantId = new UUID('f47ac10b-58cc-4372-a567-0e02b2c3d479');
  const testEventTypeId = new UUID('e0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22');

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

    useCase = new DeactivateEventType(deps);
  });

  describe('Basic Deactivate Functionality', () => {
    let existingEventType: EventType;

    beforeEach(() => {
      existingEventType = EventTypeEntity.create(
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
          id: testEventTypeId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );
    });

    it('should enforce authorization before deactivating event type', async () => {
      const validRequest: Request = {
        id: testEventTypeId,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(existingEventType);
      mockEventTypeRepository.save.mockResolvedValue(existingEventType);

      await useCase.handle(mockCtx, validRequest);

      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledWith(
        mockPrincipal,
        'delete',
        expect.objectContaining({
          kind: 'event-type',
          id: testEventTypeId.attributes.value,
          uri: `tenant/${testTenantId.attributes.value}/event-type/${testEventTypeId.attributes.value}`,
          tenant: testTenantId,
          service: SERVICE_NAME,
        }),
        'fine',
      );
    });

    it('should deactivate the event type', async () => {
      const validRequest: Request = {
        id: testEventTypeId,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(existingEventType);
      mockEventTypeRepository.save.mockResolvedValue(existingEventType);

      await useCase.handle(mockCtx, validRequest);

      expect(mockEventTypeRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          attributes: expect.objectContaining({
            isActive: false,
          }),
        }),
      );
    });

    it('should update updatedBy to the principal userId', async () => {
      const validRequest: Request = {
        id: testEventTypeId,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(existingEventType);
      mockEventTypeRepository.save.mockResolvedValue(existingEventType);

      await useCase.handle(mockCtx, validRequest);

      expect(mockEventTypeRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          updatedBy: testUserId,
        }),
      );
    });

    it('should return success response', async () => {
      const validRequest: Request = {
        id: testEventTypeId,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(existingEventType);
      mockEventTypeRepository.save.mockResolvedValue(existingEventType);

      const result = await useCase.handle(mockCtx, validRequest);

      expect(result).toEqual({ success: true });
    });

    it('should save the deactivated event type', async () => {
      const validRequest: Request = {
        id: testEventTypeId,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(existingEventType);
      mockEventTypeRepository.save.mockResolvedValue(existingEventType);

      await useCase.handle(mockCtx, validRequest);

      expect(mockEventTypeRepository.save).toHaveBeenCalledTimes(1);
      expect(mockEventTypeRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          attributes: expect.objectContaining({
            isActive: false,
          }),
        }),
      );
    });
  });

  describe('Not Found Error', () => {
    it('should throw NotFoundError when event type does not exist', async () => {
      const validRequest: Request = {
        id: testEventTypeId,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(null);

      await expect(useCase.handle(mockCtx, validRequest)).rejects.toThrow(NotFoundError);
      expect(mockEventTypeRepository.save).not.toHaveBeenCalled();
    });

    it('should include event type ID in error message', async () => {
      const validRequest: Request = {
        id: testEventTypeId,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(null);

      await expect(useCase.handle(mockCtx, validRequest)).rejects.toThrow(
        `Event type with id ${testEventTypeId.attributes.value} not found`,
      );
    });
  });

  describe('Authorization', () => {
    let existingEventType: EventType;

    beforeEach(() => {
      existingEventType = EventTypeEntity.create(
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
          id: testEventTypeId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );
    });

    it('should throw ForbiddenError when authorization fails', async () => {
      const validRequest: Request = {
        id: testEventTypeId,
      };

      mockAuthorizationService.enforceOrThrow.mockRejectedValue(
        new ForbiddenError('User not authorized to deactivate event types'),
      );

      await expect(useCase.handle(mockCtx, validRequest)).rejects.toThrow(ForbiddenError);
      expect(mockEventTypeRepository.findById).not.toHaveBeenCalled();
      expect(mockEventTypeRepository.save).not.toHaveBeenCalled();
    });

    it('should not fetch or deactivate event type if authorization fails', async () => {
      const validRequest: Request = {
        id: testEventTypeId,
      };

      mockAuthorizationService.enforceOrThrow.mockRejectedValue(new ForbiddenError('Unauthorized'));

      await expect(useCase.handle(mockCtx, validRequest)).rejects.toThrow();
      expect(mockEventTypeRepository.findById).not.toHaveBeenCalled();
      expect(mockEventTypeRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('Edge Cases', () => {
    it('should deactivate an already inactive event type', async () => {
      const inactiveEventType = EventTypeEntity.create(
        {
          tenantId: testTenantId,
          service: 'identity-svc',
          eventType: 'user.login',
          description: 'User login event',
          schemaVersion: '1.0.0',
          jsonSchema: null,
          isActive: false, // Already inactive
        },
        {
          id: testEventTypeId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      const validRequest: Request = {
        id: testEventTypeId,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(inactiveEventType);
      mockEventTypeRepository.save.mockResolvedValue(inactiveEventType);

      const result = await useCase.handle(mockCtx, validRequest);

      expect(result.success).toBe(true);
      expect(mockEventTypeRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          attributes: expect.objectContaining({
            isActive: false,
          }),
        }),
      );
    });

    it('should handle deactivation of event types with complex schemas', async () => {
      const eventTypeWithSchema = EventTypeEntity.create(
        {
          tenantId: testTenantId,
          service: 'identity-svc',
          eventType: 'user.login',
          description: 'User login event',
          schemaVersion: '1.0.0',
          jsonSchema: {
            type: 'object',
            properties: {
              user: { type: 'object' },
              timestamp: { type: 'string' },
            },
          },
          isActive: true,
        },
        {
          id: testEventTypeId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      const validRequest: Request = {
        id: testEventTypeId,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(eventTypeWithSchema);
      mockEventTypeRepository.save.mockResolvedValue(eventTypeWithSchema);

      const result = await useCase.handle(mockCtx, validRequest);

      expect(result.success).toBe(true);
      // Schema should remain intact
      expect(mockEventTypeRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          attributes: expect.objectContaining({
            jsonSchema: eventTypeWithSchema.attributes.jsonSchema,
            isActive: false,
          }),
        }),
      );
    });
  });

  describe('Tenant Isolation', () => {
    let existingEventType: EventType;

    beforeEach(() => {
      existingEventType = EventTypeEntity.create(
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
          id: testEventTypeId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );
    });

    it('should only deactivate event types for the resolved tenant', async () => {
      const validRequest: Request = {
        id: testEventTypeId,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(existingEventType);
      mockEventTypeRepository.save.mockResolvedValue(existingEventType);

      await useCase.handle(mockCtx, validRequest);

      expect(mockEventTypeRepository.findById).toHaveBeenCalledWith(testEventTypeId, testTenantId);
    });

    it('should not find event types from other tenants', async () => {
      const differentTenantId = new UUID('e47ac10b-58cc-4372-a567-0e02b2c3d480');
      const differentTenantCtx = buildMockedContext({
        principal: mockPrincipal,
        resolvedTenantId: differentTenantId,
      });

      const validRequest: Request = {
        id: testEventTypeId,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(null); // Not found in different tenant

      await expect(useCase.handle(differentTenantCtx, validRequest)).rejects.toThrow(NotFoundError);
      expect(mockEventTypeRepository.save).not.toHaveBeenCalled();
    });

    it('should verify authorization with correct tenant', async () => {
      const validRequest: Request = {
        id: testEventTypeId,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(existingEventType);
      mockEventTypeRepository.save.mockResolvedValue(existingEventType);

      await useCase.handle(mockCtx, validRequest);

      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledWith(
        mockPrincipal,
        'delete',
        expect.objectContaining({
          tenant: testTenantId,
        }),
        'fine',
      );
    });
  });
});
