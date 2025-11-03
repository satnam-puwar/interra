import { buildAlwaysTrueAuthorizationService, type Principal } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import { fastifyAuthz, type AppTokenPayload } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { AttachmentServiceMediator } from '@src/bootstrap';
import type { AllUseCases, UseCaseKey } from '@src/features/use-cases';
import {
  buildMockMediator,
  buildMockedRuntimeUseCases,
  createMockAttachmentLink,
  createMockPrincipal,
  createMockUserPayload,
} from '@src/tests/fixtures';
import type { FastifyInstance } from 'fastify';
import type { MockedObject } from 'vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyTestServer } from '../../../tests/server-factory';
import { getAttachmentLinkRoute } from './get-attachment-link.route';

vi.mock('@intterra/http', async () => {
  const actual = await vi.importActual('@intterra/http');
  return {
    ...actual,
    getAuthenticatedUser: vi.fn(),
  };
});

describe('get-attachment-link routes', () => {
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
    fastify.register(getAttachmentLinkRoute, { mediator });
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  describe('GET /:attachmentId/links', () => {
    it('should return all links for an attachment', async () => {
      const attachmentId = new UUID();
      const link1 = createMockAttachmentLink({ attachmentId });
      const link2 = createMockAttachmentLink({ attachmentId, entityType: 'MediaReport' });

      useCases['attachment-link.get'].handle.mockResolvedValue([link1, link2]);

      const response = await fastify.inject({
        method: 'GET',
        url: `/${attachmentId.attributes.value}/links`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.links).toHaveLength(2);
      expect(body.links[0].id).toBe(link1.id.attributes.value);
      expect(body.links[0].attributes.attachmentId).toBe(attachmentId.attributes.value);
      expect(body.links[0].attributes.entityType).toBe('IncidentReport');
      expect(body.links[1].attributes.entityType).toBe('MediaReport');
      expect(useCases['attachment-link.get'].handle).toHaveBeenCalledWith(
        expect.objectContaining({
          principal: mockPrincipal,
          resolvedTenantId: mockPrincipal.tenantId,
        }),
        { attachmentId: expect.any(UUID) },
      );
    });

    it('should return empty array when attachment has no links', async () => {
      const attachmentId = new UUID();
      useCases['attachment-link.get'].handle.mockResolvedValue([]);

      const response = await fastify.inject({
        method: 'GET',
        url: `/${attachmentId.attributes.value}/links`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.links).toHaveLength(0);
      expect(body.links).toEqual([]);
    });

    it('should return 404 when attachment not found', async () => {
      const attachmentId = new UUID();
      useCases['attachment-link.get'].handle.mockRejectedValue(
        new NotFoundError(`Attachment with id ${attachmentId.attributes.value} not found`),
      );

      const response = await fastify.inject({
        method: 'GET',
        url: `/${attachmentId.attributes.value}/links`,
      });

      expect(response.statusCode).toBe(404);
    });

    it('should return 400 for invalid attachment ID format', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/invalid-uuid/links',
      });

      expect(response.statusCode).toBe(400);
    });

    it('should include metadata in response', async () => {
      const attachmentId = new UUID();
      const link = createMockAttachmentLink({
        attachmentId,
        metadata: { category: 'evidence', priority: 'critical' },
      });

      useCases['attachment-link.get'].handle.mockResolvedValue([link]);

      const response = await fastify.inject({
        method: 'GET',
        url: `/${attachmentId.attributes.value}/links`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.links[0].attributes.metadata).toEqual({
        category: 'evidence',
        priority: 'critical',
      });
    });

    it('should handle links with undefined metadata', async () => {
      const attachmentId = new UUID();
      const link = createMockAttachmentLink({
        attachmentId,
        metadata: null,
      });

      useCases['attachment-link.get'].handle.mockResolvedValue([link]);

      const response = await fastify.inject({
        method: 'GET',
        url: `/${attachmentId.attributes.value}/links`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.links[0].attributes.metadata).toBeNull();
    });
  });

  describe('Schema validation', () => {
    it('should validate response schema for GET /:attachmentId/links', async () => {
      const attachmentId = new UUID();
      const link = createMockAttachmentLink({ attachmentId });

      useCases['attachment-link.get'].handle.mockResolvedValue([link]);

      const response = await fastify.inject({
        method: 'GET',
        url: `/${attachmentId.attributes.value}/links`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('links');
      expect(Array.isArray(body.links)).toBe(true);
      expect(body.links[0]).toHaveProperty('id');
      expect(body.links[0]).toHaveProperty('createdAt');
      expect(body.links[0]).toHaveProperty('createdBy');
      expect(body.links[0]).toHaveProperty('updatedAt');
      expect(body.links[0]).toHaveProperty('updatedBy');
      expect(body.links[0]).toHaveProperty('attributes');
      expect(body.links[0].attributes).toHaveProperty('tenantId');
      expect(body.links[0].attributes).toHaveProperty('attachmentId');
      expect(body.links[0].attributes).toHaveProperty('entityType');
      expect(body.links[0].attributes).toHaveProperty('entityId');
    });
  });

  describe('Error handling', () => {
    it('should handle service errors gracefully', async () => {
      const attachmentId = new UUID();
      useCases['attachment-link.get'].handle.mockRejectedValue(
        new Error('Database connection failed'),
      );

      const response = await fastify.inject({
        method: 'GET',
        url: `/${attachmentId.attributes.value}/links`,
      });

      expect(response.statusCode).toBe(500);
    });
  });
});
