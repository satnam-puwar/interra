import type { EventType } from '@domain/entities/event-type.entity';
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
import { CreateEventType, type Deps, type Request } from './create-event-type.use-case';

describe('CreateEventType Use Case', () => {
  let useCase: CreateEventType;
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

    useCase = new CreateEventType(deps);
  });

  describe('Basic Create Functionality', () => {
    const validRequest: Request = {
      service: 'identity-svc',
      eventType: 'user.login',
      description: 'User login event',
      schemaVersion: '1.0.0',
      jsonSchema: { type: 'object', properties: {} },
    };

    it('should enforce authorization before creating event type', async () => {
      const mockEventType: EventType = EventTypeEntity.create(
        {
          tenantId: testTenantId,
          service: validRequest.service,
          eventType: validRequest.eventType,
          description: validRequest.description,
          schemaVersion: validRequest.schemaVersion,
          jsonSchema: validRequest.jsonSchema ?? null,
          isActive: true,
        },
        {
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.save.mockResolvedValue(mockEventType);

      await useCase.handle(mockCtx, validRequest);

      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledWith(
        mockPrincipal,
        'create',
        expect.objectContaining({
          kind: 'event-type',
          uri: `tenant/${testTenantId.attributes.value}/event-type`,
          tenant: testTenantId,
          service: SERVICE_NAME,
        }),
        'fine',
      );
    });

    it('should create event type with correct attributes', async () => {
      const mockEventType: EventType = EventTypeEntity.create(
        {
          tenantId: testTenantId,
          service: validRequest.service,
          eventType: validRequest.eventType,
          description: validRequest.description,
          schemaVersion: validRequest.schemaVersion,
          jsonSchema: validRequest.jsonSchema ?? null,
          isActive: true,
        },
        {
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.save.mockResolvedValue(mockEventType);

      const result = await useCase.handle(mockCtx, validRequest);

      expect(mockEventTypeRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          attributes: expect.objectContaining({
            tenantId: testTenantId,
            service: validRequest.service,
            eventType: validRequest.eventType,
            description: validRequest.description,
            schemaVersion: validRequest.schemaVersion,
            isActive: true,
          }),
        }),
      );
      expect(result.eventType).toEqual(mockEventType);
    });

    it('should create event type without JSON schema if not provided', async () => {
      const requestWithoutSchema: Request = {
        service: 'identity-svc',
        eventType: 'user.logout',
        description: 'User logout event',
        schemaVersion: '1.0.0',
      };

      const mockEventType: EventType = EventTypeEntity.create(
        {
          tenantId: testTenantId,
          service: requestWithoutSchema.service,
          eventType: requestWithoutSchema.eventType,
          description: requestWithoutSchema.description,
          schemaVersion: requestWithoutSchema.schemaVersion,
          jsonSchema: null,
          isActive: true,
        },
        {
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.save.mockResolvedValue(mockEventType);

      const result = await useCase.handle(mockCtx, requestWithoutSchema);

      expect(mockEventTypeRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          attributes: expect.objectContaining({
            jsonSchema: null,
          }),
        }),
      );
      expect(result.eventType.attributes.jsonSchema).toBeNull();
    });

    it('should set createdBy and updatedBy to the principal userId', async () => {
      const mockEventType: EventType = EventTypeEntity.create(
        {
          tenantId: testTenantId,
          service: validRequest.service,
          eventType: validRequest.eventType,
          description: validRequest.description,
          schemaVersion: validRequest.schemaVersion,
          jsonSchema: validRequest.jsonSchema ?? null,
          isActive: true,
        },
        {
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.save.mockResolvedValue(mockEventType);

      await useCase.handle(mockCtx, validRequest);

      expect(mockEventTypeRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          createdBy: testUserId,
          updatedBy: testUserId,
        }),
      );
    });
  });

  describe('Authorization', () => {
    const validRequest: Request = {
      service: 'identity-svc',
      eventType: 'user.login',
      description: 'User login event',
      schemaVersion: '1.0.0',
      jsonSchema: { type: 'object', properties: {} },
    };

    it('should throw ForbiddenError when authorization fails', async () => {
      mockAuthorizationService.enforceOrThrow.mockRejectedValue(
        new ForbiddenError('User not authorized to create event types'),
      );

      await expect(useCase.handle(mockCtx, validRequest)).rejects.toThrow(ForbiddenError);
      expect(mockEventTypeRepository.save).not.toHaveBeenCalled();
    });

    it('should not create event type if authorization fails', async () => {
      mockAuthorizationService.enforceOrThrow.mockRejectedValue(new ForbiddenError('Unauthorized'));

      await expect(useCase.handle(mockCtx, validRequest)).rejects.toThrow();
      expect(mockEventTypeRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('Edge Cases', () => {
    it('should handle event types with special characters in name', async () => {
      const specialRequest: Request = {
        service: 'test-svc',
        eventType: 'user.action-performed_v2',
        description: 'Special event',
        schemaVersion: '1.0.0',
      };

      const mockEventType: EventType = EventTypeEntity.create(
        {
          tenantId: testTenantId,
          service: specialRequest.service,
          eventType: specialRequest.eventType,
          description: specialRequest.description,
          schemaVersion: specialRequest.schemaVersion,
          jsonSchema: null,
          isActive: true,
        },
        {
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.save.mockResolvedValue(mockEventType);

      const result = await useCase.handle(mockCtx, specialRequest);

      expect(result.eventType.attributes.eventType).toBe(specialRequest.eventType);
    });

    it('should handle long descriptions', async () => {
      const longDescription = 'A'.repeat(500);
      const longDescRequest: Request = {
        service: 'test-svc',
        eventType: 'test.event',
        description: longDescription,
        schemaVersion: '1.0.0',
      };

      const mockEventType: EventType = EventTypeEntity.create(
        {
          tenantId: testTenantId,
          service: longDescRequest.service,
          eventType: longDescRequest.eventType,
          description: longDescRequest.description,
          schemaVersion: longDescRequest.schemaVersion,
          jsonSchema: null,
          isActive: true,
        },
        {
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.save.mockResolvedValue(mockEventType);

      const result = await useCase.handle(mockCtx, longDescRequest);

      expect(result.eventType.attributes.description).toBe(longDescription);
    });

    it('should handle complex JSON schemas', async () => {
      const complexSchema = {
        type: 'object',
        properties: {
          user: { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' } } },
          timestamp: { type: 'string', format: 'date-time' },
          metadata: { type: 'object' },
        },
        required: ['user', 'timestamp'],
      };

      const complexRequest: Request = {
        service: 'test-svc',
        eventType: 'complex.event',
        description: 'Complex event',
        schemaVersion: '1.0.0',
        jsonSchema: complexSchema,
      };

      const mockEventType: EventType = EventTypeEntity.create(
        {
          tenantId: testTenantId,
          service: complexRequest.service,
          eventType: complexRequest.eventType,
          description: complexRequest.description,
          schemaVersion: complexRequest.schemaVersion,
          jsonSchema: complexSchema,
          isActive: true,
        },
        {
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.save.mockResolvedValue(mockEventType);

      const result = await useCase.handle(mockCtx, complexRequest);

      expect(result.eventType.attributes.jsonSchema).toEqual(complexSchema);
    });
  });

  describe('Tenant Isolation', () => {
    it('should create event type scoped to the resolved tenant', async () => {
      const differentTenantId = new UUID('e47ac10b-58cc-4372-a567-0e02b2c3d480');
      const differentCtx = buildMockedContext({
        principal: mockPrincipal,
        resolvedTenantId: differentTenantId,
      });

      const validRequest: Request = {
        service: 'identity-svc',
        eventType: 'user.login',
        description: 'User login event',
        schemaVersion: '1.0.0',
      };

      const mockEventType: EventType = EventTypeEntity.create(
        {
          tenantId: differentTenantId,
          service: validRequest.service,
          eventType: validRequest.eventType,
          description: validRequest.description,
          schemaVersion: validRequest.schemaVersion,
          jsonSchema: null,
          isActive: true,
        },
        {
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.save.mockResolvedValue(mockEventType);

      const result = await useCase.handle(differentCtx, validRequest);

      expect(mockEventTypeRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          attributes: expect.objectContaining({
            tenantId: differentTenantId,
          }),
        }),
      );
      expect(result.eventType.attributes.tenantId).toEqual(differentTenantId);
    });
  });
});
