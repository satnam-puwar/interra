import { buildAlwaysTrueAuthorizationService, type Principal } from '@intterra/authz';
import { fastifyAuthz, type AppTokenPayload } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  createMockAttachmentLink,
  createMockPrincipal,
  createMockUserPayload,
  buildMockMediator,
  buildMockedRuntimeUseCases,
} from '@src/tests/fixtures';
import type { FastifyInstance } from 'fastify';
import type { MockedObject } from 'vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyTestServer } from '../../../tests/server-factory';
import { createAttachmentLinkRoute } from './create-attachment-link.route';
import type { AttachmentServiceMediator } from '@src/bootstrap';
import type { AllUseCases, UseCaseKey } from '@src/features/use-cases';
import { NotFoundError } from '@intterra/errors';

vi.mock('@intterra/http', async () => {
  const actual = await vi.importActual('@intterra/http');
  return {
    ...actual,
    getAuthenticatedUser: vi.fn(),
  };
});

describe('create-attachment-link', () => {
  let fastify: FastifyInstance;
  let useCases: Record<UseCaseKey, MockedObject<AllUseCases>>;
  let mediator: AttachmentServiceMediator;
  let mockUserPayload: AppTokenPayload;
  let mockPrincipal: Principal;

  beforeEach(async () => {
    // Create mocked use cases
    useCases = buildMockedRuntimeUseCases();
    mockPrincipal = createMockPrincipal();
    mockUserPayload = createMockUserPayload();

    // Create the mediator with mocked use cases
    mediator = buildMockMediator(useCases);

    // Build Fastify instance
    fastify = buildFastifyTestServer();

    // simulate an authenticated user
    fastify.addHook('preHandler', async (request, _) => {
      request.userPayload = mockUserPayload;
    });

    // Apply authorization middleware
    fastify.register(fastifyAuthz, {
      authorizationService: buildAlwaysTrueAuthorizationService(),
    });

    // Register routes
    fastify.register(createAttachmentLinkRoute, {
      mediator,
    });
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  describe('POST /:attachmentId/links', () => {
    it('should create a new attachment link', async () => {
      const attachmentId = new UUID();
      const entityId = new UUID();

      const link = createMockAttachmentLink({
        attachmentId,
        entityType: 'IncidentReport',
        entityId,
      });

      useCases['attachment-link.create'].handle.mockResolvedValue(link);

      const response = await fastify.inject({
        method: 'POST',
        url: `/${attachmentId.attributes.value}/links`,
        payload: {
          entityType: 'IncidentReport',
          entityId: entityId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.id).toBe(link.id.attributes.value);
      expect(body.attributes.attachmentId).toBe(attachmentId.attributes.value);
      expect(body.attributes.entityType).toBe('IncidentReport');
      expect(body.attributes.entityId).toBe(entityId.attributes.value);

      // Verify the use case was called with correct context and request
      expect(useCases['attachment-link.create'].handle).toHaveBeenCalledWith(
        expect.objectContaining({
          principal: mockPrincipal,
          resolvedTenantId: mockPrincipal.tenantId,
          logger: expect.any(Object),
        }),
        {
          attachmentId: expect.any(UUID),
          entityType: 'IncidentReport',
          entityId: expect.any(UUID),
          metadata: undefined,
        },
      );
    });

    it('should create a link with metadata', async () => {
      const attachmentId = new UUID();
      const entityId = new UUID();
      const metadata = { category: 'evidence', priority: 'high' };
      const link = createMockAttachmentLink({
        attachmentId,
        entityType: 'IncidentReport',
        entityId,
        metadata,
      });

      useCases['attachment-link.create'].handle.mockResolvedValue(link);

      const response = await fastify.inject({
        method: 'POST',
        url: `/${attachmentId.attributes.value}/links`,
        payload: {
          entityType: 'IncidentReport',
          entityId: entityId.attributes.value,
          metadata,
        },
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.attributes.metadata).toEqual(metadata);

      // Verify the use case was called with correct context and request
      expect(useCases['attachment-link.create'].handle).toHaveBeenCalledWith(
        expect.objectContaining({
          principal: mockPrincipal,
          resolvedTenantId: mockPrincipal.tenantId,
          logger: expect.any(Object),
        }),
        {
          attachmentId: expect.any(UUID),
          entityType: 'IncidentReport',
          entityId: expect.any(UUID),
          metadata,
        },
      );
    });

    it('should return 400 for missing entityType', async () => {
      const attachmentId = new UUID();
      const entityId = new UUID();

      const response = await fastify.inject({
        method: 'POST',
        url: `/${attachmentId.attributes.value}/links`,
        payload: {
          entityId: entityId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(400);
    });

    it('should return 400 for missing entityId', async () => {
      const attachmentId = new UUID();

      const response = await fastify.inject({
        method: 'POST',
        url: `/${attachmentId.attributes.value}/links`,
        payload: {
          entityType: 'IncidentReport',
        },
      });

      expect(response.statusCode).toBe(400);
    });

    it('should return 400 for invalid entityId format', async () => {
      const attachmentId = new UUID();

      const response = await fastify.inject({
        method: 'POST',
        url: `/${attachmentId.attributes.value}/links`,
        payload: {
          entityType: 'IncidentReport',
          entityId: 'invalid-uuid',
        },
      });

      expect(response.statusCode).toBe(400);
    });

    it('should return 400 for empty entityType', async () => {
      const attachmentId = new UUID();
      const entityId = new UUID();

      const response = await fastify.inject({
        method: 'POST',
        url: `/${attachmentId.attributes.value}/links`,
        payload: {
          entityType: '',
          entityId: entityId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(400);
    });

    it('should return 400 for entityType exceeding max length', async () => {
      const attachmentId = new UUID();
      const entityId = new UUID();
      const longEntityType = 'a'.repeat(101); // maxLength is 100

      const response = await fastify.inject({
        method: 'POST',
        url: `/${attachmentId.attributes.value}/links`,
        payload: {
          entityType: longEntityType,
          entityId: entityId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(400);
    });

    it('should return 404 when attachment not found', async () => {
      const attachmentId = new UUID();
      const entityId = new UUID();

      useCases['attachment-link.create'].handle.mockRejectedValue(
        new NotFoundError(`Attachment with id ${attachmentId.attributes.value} not found`),
      );

      const response = await fastify.inject({
        method: 'POST',
        url: `/${attachmentId.attributes.value}/links`,
        payload: {
          entityType: 'IncidentReport',
          entityId: entityId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(404);
    });
  });

  describe('Schema validation', () => {
    it('should validate response schema for POST /:attachmentId/links', async () => {
      const attachmentId = new UUID();
      const entityId = new UUID();
      const link = createMockAttachmentLink({ attachmentId, entityId });

      useCases['attachment-link.create'].handle.mockResolvedValue(link);

      const response = await fastify.inject({
        method: 'POST',
        url: `/${attachmentId.attributes.value}/links`,
        payload: {
          entityType: 'IncidentReport',
          entityId: entityId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('id');
      expect(body).toHaveProperty('createdAt');
      expect(body).toHaveProperty('createdBy');
      expect(body).toHaveProperty('updatedAt');
      expect(body).toHaveProperty('updatedBy');
      expect(body).toHaveProperty('attributes');
      expect(body.attributes).toHaveProperty('tenantId');
      expect(body.attributes).toHaveProperty('attachmentId');
      expect(body.attributes).toHaveProperty('entityType');
      expect(body.attributes).toHaveProperty('entityId');
    });
  });

  describe('Error handling', () => {
    it('should handle validation errors in POST', async () => {
      const attachmentId = new UUID();

      const response = await fastify.inject({
        method: 'POST',
        url: `/${attachmentId.attributes.value}/links`,
        payload: {
          // Missing required fields
        },
      });

      expect(response.statusCode).toBe(400);
    });
  });
});
