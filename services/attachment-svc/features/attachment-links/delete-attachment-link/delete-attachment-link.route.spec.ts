import { buildAlwaysTrueAuthorizationService, type Principal } from '@intterra/authz';
import { fastifyAuthz, type AppTokenPayload } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import { createMockPrincipal, createMockUseCase, createMockUserPayload } from '@src/tests/fixtures';
import type { FastifyInstance } from 'fastify';
import type { MockedObject } from 'vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyTestServer } from '../../../tests/server-factory';
import { buildDeleteAttachmentLinkRoute } from './delete-attachment-link.route';
import type { IDeleteAttachmentLinkUseCase } from './delete-attachment-link.use-case';

vi.mock('@intterra/http', async () => {
  const actual = await vi.importActual('@intterra/http');
  return {
    ...actual,
    getAuthenticatedUser: vi.fn(),
  };
});

describe('delete-attachment-link', () => {
  let fastify: FastifyInstance;
  let deleteAttachmentLink: MockedObject<IDeleteAttachmentLinkUseCase>;
  let mockUserPayload: AppTokenPayload;
  let mockPrincipal: Principal;

  beforeEach(async () => {
    // Create mocked service
    deleteAttachmentLink = createMockUseCase();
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
    buildDeleteAttachmentLinkRoute(fastify, deleteAttachmentLink);
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  describe('DELETE /attachments/:attachmentId/links/:linkId', () => {
    it('should call removeAttachmentLink and return 204', async () => {
      const attachmentId = new UUID();
      const linkId = new UUID();
      deleteAttachmentLink.execute.mockResolvedValue();

      const response = await fastify.inject({
        method: 'DELETE',
        url: `/attachments/${attachmentId.attributes.value}/links/${linkId.attributes.value}`,
      });

      expect(response.statusCode).toBe(204);
      expect(deleteAttachmentLink.execute).toHaveBeenCalledWith({
        attachmentId: expect.any(UUID),
        linkId: expect.any(UUID),
        principal: mockPrincipal,
        tenantId: mockPrincipal.tenantId,
      });
    });
    it('should delete an attachment link', async () => {
      const attachmentId = new UUID();
      const linkId = new UUID();

      deleteAttachmentLink.execute.mockResolvedValue();

      const response = await fastify.inject({
        method: 'DELETE',
        url: `/attachments/${attachmentId.attributes.value}/links/${linkId.attributes.value}`,
      });

      expect(response.statusCode).toBe(204);
      expect(response.body).toBe('');
      expect(deleteAttachmentLink.execute).toHaveBeenCalledWith({
        attachmentId: expect.any(UUID),
        linkId: expect.any(UUID),
        principal: mockPrincipal,
        tenantId: mockPrincipal.tenantId,
      });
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

      deleteAttachmentLink.execute.mockRejectedValue(
        new Error(`AttachmentLink with id ${linkId.attributes.value} not found`),
      );

      const response = await fastify.inject({
        method: 'DELETE',
        url: `/attachments/${attachmentId.attributes.value}/links/${linkId.attributes.value}`,
      });

      expect(response.statusCode).toBe(500);
    });
  });
});
