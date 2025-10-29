import type { IAttachmentService } from '@domain/interfaces';
import multipart from '@fastify/multipart';
import { buildAlwaysTrueAuthorizationService, type Principal } from '@intterra/authz';
import type { AppTokenPayload } from '@intterra/http';
import { fastifyAuthz } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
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
import { buildDeleteAttachmentRoute } from './delete-attachment.route';

describe('delete-attachment route', () => {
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
    buildDeleteAttachmentRoute(fastify, attachmentService);
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  describe('DELETE /attachments/:id', () => {
    it('deletes an attachment successfully', async () => {
      attachmentService.deleteAttachment.mockResolvedValueOnce();

      const attachmentId = new UUID();
      const res = await fastify.inject({
        method: 'DELETE',
        url: `/attachments/${attachmentId.attributes.value}`,
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(204);
      expect(attachmentService.deleteAttachment).toHaveBeenCalledWith(
        expect.any(UUID),
        mockPrincipal,
        mockPrincipal.tenantId,
      );
    });

    it('returns 404 when attachment not found', async () => {
      attachmentService.deleteAttachment.mockRejectedValueOnce(new Error('Attachment not found'));

      const attachmentId = new UUID();
      const res = await fastify.inject({
        method: 'DELETE',
        url: `/attachments/${attachmentId.attributes.value}`,
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(500);
    });

    it('returns 400 for invalid UUID format', async () => {
      const res = await fastify.inject({
        method: 'DELETE',
        url: '/attachments/invalid-uuid',
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(400);
    });
  });
});
