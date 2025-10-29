import type { IAttachmentService } from '@domain/interfaces';
import multipart from '@fastify/multipart';
import { buildAlwaysTrueAuthorizationService, type Principal } from '@intterra/authz';
import type { AppTokenPayload } from '@intterra/http';
import { fastifyAuthz } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  createMockAttachment,
  createMockAttachmentService,
  createMockPrincipal,
  createMockUserPayload,
  tenant1Id,
  user1Id,
} from '@src/tests/fixtures';
import type { FastifyInstance } from 'fastify';
import type { MockedObject } from 'vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyTestServer } from '../../../tests/server-factory';
import { buildGetAttachmentRoute } from './get-attachment.route';

describe('get-attachment route', () => {
  let fastify: FastifyInstance;
  let attachmentService: MockedObject<IAttachmentService>;
  let mockUserPayload: AppTokenPayload;
  let mockPrincipal: Principal;

  beforeEach(async () => {
    // Create mocked service
    attachmentService = createMockAttachmentService();
    mockPrincipal = createMockPrincipal({ userId: user1Id, tenantId: tenant1Id });
    mockUserPayload = createMockUserPayload();

    // Build Fastify instance
    fastify = buildFastifyTestServer();

    // Register multipart support for file uploads
    await fastify.register(multipart);

    // simulate an authenticated user
    fastify.addHook('preHandler', async (request, _) => {
      request.userPayload = mockUserPayload;
    });

    // Apply authorization middleware
    fastify.register(fastifyAuthz, {
      authorizationService: buildAlwaysTrueAuthorizationService(),
    });

    // Register routes
    buildGetAttachmentRoute(fastify, attachmentService);
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  describe('GET /attachments/:id', () => {
    it('returns attachment metadata by id', async () => {
      const mockAttachment = createMockAttachment();
      attachmentService.getAttachment.mockResolvedValueOnce(mockAttachment);

      const res = await fastify.inject({
        method: 'GET',
        url: `/attachments/${mockAttachment.id.attributes.value}`,
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(200);
      expect(attachmentService.getAttachment).toHaveBeenCalledWith(
        expect.any(UUID),
        mockPrincipal,
        mockPrincipal.tenantId,
      );

      const body = JSON.parse(res.body);
      expect(body).toMatchObject({
        id: mockAttachment.id.attributes.value,
        attributes: {
          tenantId: mockAttachment.attributes.tenantId.attributes.value,
          fileName: mockAttachment.attributes.fileName,
          fileDescription: mockAttachment.attributes.fileDescription,
          fileSize: mockAttachment.attributes.fileSize,
          fileHash: mockAttachment.attributes.fileHash,
          contentType: mockAttachment.attributes.contentType,
          version: mockAttachment.attributes.version,
        },
      });
    });

    it('returns 404 when attachment not found', async () => {
      attachmentService.getAttachment.mockResolvedValueOnce(null);

      const attachmentId = new UUID();
      const res = await fastify.inject({
        method: 'GET',
        url: `/attachments/${attachmentId.attributes.value}`,
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(404);
      const body = JSON.parse(res.body);
      expect(body).toMatchObject({
        error: 'Not Found',
      });
    });

    it('returns 400 for invalid UUID format', async () => {
      const res = await fastify.inject({
        method: 'GET',
        url: '/attachments/invalid-uuid',
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(400);
    });
  });

  describe('content type validation', () => {
    it('returns JSON content type for all endpoints', async () => {
      const mockAttachment = createMockAttachment();
      attachmentService.getAttachment.mockResolvedValueOnce(mockAttachment);
      attachmentService.searchAttachments.mockResolvedValueOnce({
        data: [],
        pagination: { limit: 100, hasMore: false },
      });

      const endpoints = [
        { method: 'GET', url: `/attachments/${mockAttachment.id.attributes.value}` },
      ];

      for (const endpoint of endpoints) {
        const res = await fastify.inject({
          method: endpoint.method as any,
          url: endpoint.url,
          headers: {
            'x-tenant-id': mockPrincipal.tenantId.attributes.value,
          },
        });

        expect(res.headers['content-type']).toContain('application/json');
      }
    });
  });

  describe('error handling', () => {
    it('handles service errors gracefully', async () => {
      attachmentService.getAttachment.mockRejectedValueOnce(new Error('Database connection error'));

      const attachmentId = new UUID();
      const res = await fastify.inject({
        method: 'GET',
        url: `/attachments/${attachmentId.attributes.value}`,
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(500);
    });
  });
});
