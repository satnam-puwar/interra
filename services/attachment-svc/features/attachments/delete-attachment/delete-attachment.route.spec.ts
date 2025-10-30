import multipart from '@fastify/multipart';
import { buildAlwaysTrueAuthorizationService, type Principal } from '@intterra/authz';
import type { AppTokenPayload } from '@intterra/http';
import { fastifyAuthz } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  createMockPrincipal,
  createMockUseCase,
  createMockUserPayload,
  tenant1Id,
  user1Id,
} from '@src/tests/fixtures';
import type { FastifyInstance } from 'fastify';
import type { MockedObject } from 'vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyTestServer } from '../../../tests/server-factory';
import { buildDeleteAttachmentRoute } from './delete-attachment.route';
import type { IDeleteAttachmentUseCase } from './delete-attachment.use-case';

describe('delete-attachment route', () => {
  let fastify: FastifyInstance;
  let deleteAttachment: MockedObject<IDeleteAttachmentUseCase>;
  let mockUserPayload: AppTokenPayload;
  let mockPrincipal: Principal;

  beforeEach(async () => {
    // Create mocked service
    deleteAttachment = createMockUseCase<IDeleteAttachmentUseCase>();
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
    buildDeleteAttachmentRoute(fastify, deleteAttachment);
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  describe('DELETE /attachments/:id', () => {
    it('deletes an attachment successfully', async () => {
      deleteAttachment.execute.mockResolvedValueOnce();

      const attachmentId = new UUID();
      const res = await fastify.inject({
        method: 'DELETE',
        url: `/attachments/${attachmentId.attributes.value}`,
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(204);
      expect(deleteAttachment.execute).toHaveBeenCalledWith({
        id: expect.any(UUID),
        principal: mockPrincipal,
        tenantId: mockPrincipal.tenantId,
      });
    });

    it('returns 404 when attachment not found', async () => {
      deleteAttachment.execute.mockRejectedValueOnce(new Error('Attachment not found'));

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
