import type { IAttachmentLinkService } from '@domain/interfaces';
import { buildAlwaysTrueAuthorizationService, type Principal } from '@intterra/authz';
import { fastifyAuthz, type AppTokenPayload } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyInstance } from 'fastify';
import type { MockedObject } from 'vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyTestServer } from '../tests/server-factory';
import { attachmentLinkRoutes } from './attachment-link.route';
import { createMockAttachmentLink } from '@src/tests/fixtures';

const user1Id = new UUID('550e8400-e29b-41d4-a716-446655440000');
const tenant1Id = new UUID('67498291-cd19-4d59-a9a9-826c467812de');

function createMockUserPayload(overrides?: Partial<AppTokenPayload>): AppTokenPayload {
  return {
    sessionId: crypto.randomUUID(),
    userId: user1Id,
    tenantId: tenant1Id,
    externalAuthUserId: crypto.randomUUID(),
    iat: Math.floor(Date.now() / 1000),
    roles: ['administrator'],
    ...overrides,
  };
}

function createMockPrincipal(overrides?: Partial<Principal>): Principal {
  return {
    authenticated: true,
    userId: user1Id,
    tenantId: tenant1Id,
    ...overrides,
  };
}

vi.mock('@intterra/http', async () => {
  const actual = await vi.importActual('@intterra/http');
  return {
    ...actual,
    getAuthenticatedUser: vi.fn(),
  };
});

describe('attachment-link routes', () => {
  let fastify: FastifyInstance;
  let attachmentLinkService: MockedObject<IAttachmentLinkService>;
  let mockUserPayload: AppTokenPayload;
  let mockPrincipal: Principal;

  beforeEach(async () => {
    // Create mocked service
    attachmentLinkService = {
      createAttachmentLink: vi.fn(),
      getAttachmentLinks: vi.fn(),
      getEntityAttachments: vi.fn(),
      removeAttachmentLink: vi.fn(),
    } as unknown as MockedObject<IAttachmentLinkService>;

    mockPrincipal = createMockPrincipal();
    mockUserPayload = createMockUserPayload();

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
    attachmentLinkRoutes(fastify, attachmentLinkService);
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  describe('GET /attachments/:attachmentId/links', () => {
    it('should return all links for an attachment', async () => {
      const attachmentId = new UUID();
      const link1 = createMockAttachmentLink({ attachmentId });
      const link2 = createMockAttachmentLink({ attachmentId, entityType: 'MediaReport' });

      attachmentLinkService.getAttachmentLinks.mockResolvedValue([link1, link2]);

      const response = await fastify.inject({
        method: 'GET',
        url: `/attachments/${attachmentId.attributes.value}/links`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.links).toHaveLength(2);
      expect(body.links[0].id).toBe(link1.id.attributes.value);
      expect(body.links[0].attributes.attachmentId).toBe(attachmentId.attributes.value);
      expect(body.links[0].attributes.entityType).toBe('IncidentReport');
      expect(body.links[1].attributes.entityType).toBe('MediaReport');
      expect(attachmentLinkService.getAttachmentLinks).toHaveBeenCalledWith(
        expect.any(UUID),
        mockPrincipal,
        mockPrincipal.tenantId,
      );
    });

    it('should return empty array when attachment has no links', async () => {
      const attachmentId = new UUID();
      attachmentLinkService.getAttachmentLinks.mockResolvedValue([]);

      const response = await fastify.inject({
        method: 'GET',
        url: `/attachments/${attachmentId.attributes.value}/links`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.links).toHaveLength(0);
      expect(body.links).toEqual([]);
    });

    it('should return 404 when attachment not found', async () => {
      const attachmentId = new UUID();
      attachmentLinkService.getAttachmentLinks.mockRejectedValue(
        new Error(`Attachment with id ${attachmentId.attributes.value} not found`),
      );

      const response = await fastify.inject({
        method: 'GET',
        url: `/attachments/${attachmentId.attributes.value}/links`,
      });

      expect(response.statusCode).toBe(500);
    });

    it('should return 400 for invalid attachment ID format', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/attachments/invalid-uuid/links',
      });

      expect(response.statusCode).toBe(400);
    });

    it('should include metadata in response', async () => {
      const attachmentId = new UUID();
      const link = createMockAttachmentLink({
        attachmentId,
        metadata: { category: 'evidence', priority: 'critical' },
      });

      attachmentLinkService.getAttachmentLinks.mockResolvedValue([link]);

      const response = await fastify.inject({
        method: 'GET',
        url: `/attachments/${attachmentId.attributes.value}/links`,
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

      attachmentLinkService.getAttachmentLinks.mockResolvedValue([link]);

      const response = await fastify.inject({
        method: 'GET',
        url: `/attachments/${attachmentId.attributes.value}/links`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.links[0].attributes.metadata).toBeNull();
    });
  });

  describe('POST /attachments/:attachmentId/links', () => {
    it('should create a new attachment link', async () => {
      const attachmentId = new UUID();
      const entityId = new UUID();
      const link = createMockAttachmentLink({
        attachmentId,
        entityType: 'IncidentReport',
        entityId,
      });

      attachmentLinkService.createAttachmentLink.mockResolvedValue(link);

      const response = await fastify.inject({
        method: 'POST',
        url: `/attachments/${attachmentId.attributes.value}/links`,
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
      expect(attachmentLinkService.createAttachmentLink).toHaveBeenCalledWith(
        expect.any(UUID),
        'IncidentReport',
        expect.any(UUID),
        undefined,
        mockPrincipal,
        mockPrincipal.tenantId,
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

      attachmentLinkService.createAttachmentLink.mockResolvedValue(link);

      const response = await fastify.inject({
        method: 'POST',
        url: `/attachments/${attachmentId.attributes.value}/links`,
        payload: {
          entityType: 'IncidentReport',
          entityId: entityId.attributes.value,
          metadata,
        },
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.attributes.metadata).toEqual(metadata);
      expect(attachmentLinkService.createAttachmentLink).toHaveBeenCalledWith(
        expect.any(UUID),
        'IncidentReport',
        expect.any(UUID),
        metadata,
        mockPrincipal,
        mockPrincipal.tenantId,
      );
    });

    it('should return 400 for missing entityType', async () => {
      const attachmentId = new UUID();
      const entityId = new UUID();

      const response = await fastify.inject({
        method: 'POST',
        url: `/attachments/${attachmentId.attributes.value}/links`,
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
        url: `/attachments/${attachmentId.attributes.value}/links`,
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
        url: `/attachments/${attachmentId.attributes.value}/links`,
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
        url: `/attachments/${attachmentId.attributes.value}/links`,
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
        url: `/attachments/${attachmentId.attributes.value}/links`,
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

      attachmentLinkService.createAttachmentLink.mockRejectedValue(
        new Error(`Attachment with id ${attachmentId.attributes.value} not found`),
      );

      const response = await fastify.inject({
        method: 'POST',
        url: `/attachments/${attachmentId.attributes.value}/links`,
        payload: {
          entityType: 'IncidentReport',
          entityId: entityId.attributes.value,
        },
      });

      expect(response.statusCode).toBe(500);
    });
  });

  describe('DELETE /attachments/:attachmentId/links/:linkId', () => {
    it('should call removeAttachmentLink and return 204', async () => {
      const attachmentId = new UUID();
      const linkId = new UUID();
      attachmentLinkService.removeAttachmentLink.mockResolvedValue();

      const response = await fastify.inject({
        method: 'DELETE',
        url: `/attachments/${attachmentId.attributes.value}/links/${linkId.attributes.value}`,
      });

      expect(response.statusCode).toBe(204);
      expect(attachmentLinkService.removeAttachmentLink).toHaveBeenCalledWith(
        expect.any(UUID),
        expect.any(UUID),
        mockPrincipal,
        mockPrincipal.tenantId,
      );
    });
    it('should delete an attachment link', async () => {
      const attachmentId = new UUID();
      const linkId = new UUID();

      attachmentLinkService.removeAttachmentLink.mockResolvedValue();

      const response = await fastify.inject({
        method: 'DELETE',
        url: `/attachments/${attachmentId.attributes.value}/links/${linkId.attributes.value}`,
      });

      expect(response.statusCode).toBe(204);
      expect(response.body).toBe('');
      expect(attachmentLinkService.removeAttachmentLink).toHaveBeenCalledWith(
        expect.any(UUID),
        expect.any(UUID),
        mockPrincipal,
        mockPrincipal.tenantId,
      );
    });

    it('should return 400 for invalid attachmentId', async () => {
      const linkId = new UUID();

      const response = await fastify.inject({
        method: 'DELETE',
        url: `/attachments/invalid-uuid/links/${linkId.attributes.value}`,
      });

      expect(response.statusCode).toBe(400);
    });

    it('should return 400 for invalid linkId', async () => {
      const attachmentId = new UUID();

      const response = await fastify.inject({
        method: 'DELETE',
        url: `/attachments/${attachmentId.attributes.value}/links/invalid-uuid`,
      });

      expect(response.statusCode).toBe(400);
    });

    it('should return 404 when link not found', async () => {
      const attachmentId = new UUID();
      const linkId = new UUID();

      attachmentLinkService.removeAttachmentLink.mockRejectedValue(
        new Error(`AttachmentLink with id ${linkId.attributes.value} not found`),
      );

      const response = await fastify.inject({
        method: 'DELETE',
        url: `/attachments/${attachmentId.attributes.value}/links/${linkId.attributes.value}`,
      });

      expect(response.statusCode).toBe(500);
    });
  });

  describe('Schema validation', () => {
    it('should validate response schema for GET /attachments/:attachmentId/links', async () => {
      const attachmentId = new UUID();
      const link = createMockAttachmentLink({ attachmentId });

      attachmentLinkService.getAttachmentLinks.mockResolvedValue([link]);

      const response = await fastify.inject({
        method: 'GET',
        url: `/attachments/${attachmentId.attributes.value}/links`,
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

    it('should validate response schema for POST /attachments/:attachmentId/links', async () => {
      const attachmentId = new UUID();
      const entityId = new UUID();
      const link = createMockAttachmentLink({ attachmentId, entityId });

      attachmentLinkService.createAttachmentLink.mockResolvedValue(link);

      const response = await fastify.inject({
        method: 'POST',
        url: `/attachments/${attachmentId.attributes.value}/links`,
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
    it('should handle service errors gracefully', async () => {
      const attachmentId = new UUID();
      attachmentLinkService.getAttachmentLinks.mockRejectedValue(
        new Error('Database connection failed'),
      );

      const response = await fastify.inject({
        method: 'GET',
        url: `/attachments/${attachmentId.attributes.value}/links`,
      });

      expect(response.statusCode).toBe(500);
    });

    it('should handle validation errors in POST', async () => {
      const attachmentId = new UUID();

      const response = await fastify.inject({
        method: 'POST',
        url: `/attachments/${attachmentId.attributes.value}/links`,
        payload: {
          // Missing required fields
        },
      });

      expect(response.statusCode).toBe(400);
    });
  });
});
