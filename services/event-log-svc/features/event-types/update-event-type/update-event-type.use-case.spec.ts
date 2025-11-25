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
import { UpdateEventType, type Deps, type Request } from './update-event-type.use-case';

describe('UpdateEventType Use Case', () => {
  let useCase: UpdateEventType;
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

    useCase = new UpdateEventType(deps);
  });

  describe('Basic Update Functionality', () => {
    let existingEventType: EventType;

    beforeEach(() => {
      existingEventType = EventTypeEntity.create(
        {
          tenantId: testTenantId,
          service: 'identity-svc',
          eventType: 'user.login',
          description: 'Original description',
          schemaVersion: '1.0.0',
          jsonSchema: { type: 'object' },
          isActive: true,
        },
        {
          id: testEventTypeId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );
    });

    it('should enforce authorization before updating event type', async () => {
      const validRequest: Request = {
        id: testEventTypeId,
        description: 'Updated description',
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(existingEventType);
      mockEventTypeRepository.save.mockResolvedValue(existingEventType);

      await useCase.handle(mockCtx, validRequest);

      expect(mockAuthorizationService.enforceOrThrow).toHaveBeenCalledWith(
        mockPrincipal,
        'update',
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

    it('should update description when provided', async () => {
      const validRequest: Request = {
        id: testEventTypeId,
        description: 'Updated description',
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(existingEventType);
      mockEventTypeRepository.save.mockResolvedValue(existingEventType);

      await useCase.handle(mockCtx, validRequest);

      expect(mockEventTypeRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          attributes: expect.objectContaining({
            description: 'Updated description',
          }),
        }),
      );
    });

    it('should update schema version when provided', async () => {
      const validRequest: Request = {
        id: testEventTypeId,
        schemaVersion: '2.0.0',
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(existingEventType);
      mockEventTypeRepository.save.mockResolvedValue(existingEventType);

      await useCase.handle(mockCtx, validRequest);

      expect(mockEventTypeRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          attributes: expect.objectContaining({
            schemaVersion: '2.0.0',
          }),
        }),
      );
    });

    it('should update JSON schema when provided', async () => {
      const newSchema = { type: 'object', properties: { name: { type: 'string' } } };
      const validRequest: Request = {
        id: testEventTypeId,
        jsonSchema: newSchema,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(existingEventType);
      mockEventTypeRepository.save.mockResolvedValue(existingEventType);

      await useCase.handle(mockCtx, validRequest);

      expect(mockEventTypeRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          attributes: expect.objectContaining({
            jsonSchema: newSchema,
          }),
        }),
      );
    });

    it('should update multiple fields simultaneously', async () => {
      const newSchema = { type: 'object', properties: {} };
      const validRequest: Request = {
        id: testEventTypeId,
        description: 'New description',
        schemaVersion: '3.0.0',
        jsonSchema: newSchema,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(existingEventType);
      mockEventTypeRepository.save.mockResolvedValue(existingEventType);

      await useCase.handle(mockCtx, validRequest);

      expect(mockEventTypeRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          attributes: expect.objectContaining({
            description: 'New description',
            schemaVersion: '3.0.0',
            jsonSchema: newSchema,
          }),
        }),
      );
    });

    it('should update updatedBy to the principal userId', async () => {
      const validRequest: Request = {
        id: testEventTypeId,
        description: 'Updated description',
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

    it('should return the updated event type', async () => {
      const validRequest: Request = {
        id: testEventTypeId,
        description: 'Updated description',
      };

      const updatedEventType = { ...existingEventType };
      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(existingEventType);
      mockEventTypeRepository.save.mockResolvedValue(updatedEventType);

      const result = await useCase.handle(mockCtx, validRequest);

      expect(result.eventType).toEqual(updatedEventType);
    });
  });

  describe('Not Found Error', () => {
    it('should throw NotFoundError when event type does not exist', async () => {
      const validRequest: Request = {
        id: testEventTypeId,
        description: 'Updated description',
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(null);

      await expect(useCase.handle(mockCtx, validRequest)).rejects.toThrow(NotFoundError);
      expect(mockEventTypeRepository.save).not.toHaveBeenCalled();
    });

    it('should include event type ID in error message', async () => {
      const validRequest: Request = {
        id: testEventTypeId,
        description: 'Updated description',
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
          description: 'Original description',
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
        description: 'Updated description',
      };

      mockAuthorizationService.enforceOrThrow.mockRejectedValue(
        new ForbiddenError('User not authorized to update event types'),
      );

      await expect(useCase.handle(mockCtx, validRequest)).rejects.toThrow(ForbiddenError);
      expect(mockEventTypeRepository.findById).not.toHaveBeenCalled();
      expect(mockEventTypeRepository.save).not.toHaveBeenCalled();
    });

    it('should not fetch or update event type if authorization fails', async () => {
      const validRequest: Request = {
        id: testEventTypeId,
        description: 'Updated description',
      };

      mockAuthorizationService.enforceOrThrow.mockRejectedValue(new ForbiddenError('Unauthorized'));

      await expect(useCase.handle(mockCtx, validRequest)).rejects.toThrow();
      expect(mockEventTypeRepository.findById).not.toHaveBeenCalled();
      expect(mockEventTypeRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('Edge Cases', () => {
    let existingEventType: EventType;

    beforeEach(() => {
      existingEventType = EventTypeEntity.create(
        {
          tenantId: testTenantId,
          service: 'identity-svc',
          eventType: 'user.login',
          description: 'Original description',
          schemaVersion: '1.0.0',
          jsonSchema: { type: 'object' },
          isActive: true,
        },
        {
          id: testEventTypeId,
          createdBy: testUserId,
          updatedBy: testUserId,
        },
      );
    });

    it('should handle setting JSON schema to null', async () => {
      const validRequest: Request = {
        id: testEventTypeId,
        jsonSchema: null,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(existingEventType);
      mockEventTypeRepository.save.mockResolvedValue(existingEventType);

      await useCase.handle(mockCtx, validRequest);

      expect(mockEventTypeRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          attributes: expect.objectContaining({
            jsonSchema: null,
          }),
        }),
      );
    });

    it('should handle updating only schema version without schema', async () => {
      const validRequest: Request = {
        id: testEventTypeId,
        schemaVersion: '2.0.0',
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(existingEventType);
      mockEventTypeRepository.save.mockResolvedValue(existingEventType);

      await useCase.handle(mockCtx, validRequest);

      expect(mockEventTypeRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          attributes: expect.objectContaining({
            schemaVersion: '2.0.0',
            // Should preserve existing schema
            jsonSchema: existingEventType.attributes.jsonSchema,
          }),
        }),
      );
    });

    it('should handle empty description', async () => {
      const validRequest: Request = {
        id: testEventTypeId,
        description: '',
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(existingEventType);
      mockEventTypeRepository.save.mockResolvedValue(existingEventType);

      await useCase.handle(mockCtx, validRequest);

      expect(mockEventTypeRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          attributes: expect.objectContaining({
            description: '',
          }),
        }),
      );
    });

    it('should handle very long descriptions', async () => {
      const longDescription = 'A'.repeat(1000);
      const validRequest: Request = {
        id: testEventTypeId,
        description: longDescription,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(existingEventType);
      mockEventTypeRepository.save.mockResolvedValue(existingEventType);

      await useCase.handle(mockCtx, validRequest);

      expect(mockEventTypeRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          attributes: expect.objectContaining({
            description: longDescription,
          }),
        }),
      );
    });

    it('should handle complex nested JSON schemas', async () => {
      const complexSchema = {
        type: 'object',
        properties: {
          user: {
            type: 'object',
            properties: {
              profile: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  email: { type: 'string', format: 'email' },
                },
              },
            },
          },
        },
      };

      const validRequest: Request = {
        id: testEventTypeId,
        jsonSchema: complexSchema,
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(existingEventType);
      mockEventTypeRepository.save.mockResolvedValue(existingEventType);

      await useCase.handle(mockCtx, validRequest);

      expect(mockEventTypeRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          attributes: expect.objectContaining({
            jsonSchema: complexSchema,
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
          description: 'Original description',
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

    it('should only update event types for the resolved tenant', async () => {
      const validRequest: Request = {
        id: testEventTypeId,
        description: 'Updated description',
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(existingEventType);
      mockEventTypeRepository.save.mockResolvedValue(existingEventType);

      await useCase.handle(mockCtx, validRequest);

      expect(mockEventTypeRepository.findById).toHaveBeenCalledWith(testEventTypeId, testTenantId);
    });

    it('should not find event types from other tenants', async () => {
      const differentTenantCtx = buildMockedContext({
        principal: mockPrincipal,
        resolvedTenantId: new UUID('e47ac10b-58cc-4372-a567-0e02b2c3d480'),
      });

      const validRequest: Request = {
        id: testEventTypeId,
        description: 'Updated description',
      };

      mockAuthorizationService.enforceOrThrow.mockResolvedValue(undefined);
      mockEventTypeRepository.findById.mockResolvedValue(null); // Not found in different tenant

      await expect(useCase.handle(differentTenantCtx, validRequest)).rejects.toThrow(NotFoundError);
    });
  });
});
