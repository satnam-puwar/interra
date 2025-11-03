import multipart from '@fastify/multipart';
import { buildAlwaysTrueAuthorizationService, type Principal } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import type { AppTokenPayload } from '@intterra/http';
import { fastifyAuthz } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { AttachmentServiceMediator } from '@src/bootstrap';
import type { AllUseCases, UseCaseKey } from '@src/features/use-cases';
import {
  buildMockMediator,
  buildMockedRuntimeUseCases,
  createMockPrincipal,
  createMockUserPayload,
  tenant1Id,
  user1Id,
} from '@src/tests/fixtures';
import type { FastifyInstance } from 'fastify';
import type { MockedObject } from 'vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyTestServer } from '../../../tests/server-factory';
import { deleteAttachmentRoute } from './delete-attachment.route';

describe('delete-attachment route', () => {
  let fastify: FastifyInstance;
  let useCases: Record<UseCaseKey, MockedObject<AllUseCases>>;
  let mediator: AttachmentServiceMediator;
  let mockUserPayload: AppTokenPayload;
  let mockPrincipal: Principal;

  beforeEach(async () => {
    // Create mocked use cases
    useCases = buildMockedRuntimeUseCases();
    mockPrincipal = createMockPrincipal({ userId: user1Id, tenantId: tenant1Id });
    mockUserPayload = createMockUserPayload();

    // Create the mediator with mocked use cases
    mediator = buildMockMediator(useCases);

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
    fastify.register(deleteAttachmentRoute, { mediator });
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  describe('DELETE /:id', () => {
    it('deletes an attachment successfully', async () => {
      useCases['attachment.delete'].handle.mockResolvedValue();

      const attachmentId = new UUID();
      const res = await fastify.inject({
        method: 'DELETE',
        url: `/${attachmentId.attributes.value}`,
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(204);
      expect(useCases['attachment.delete'].handle).toHaveBeenCalledWith(
        expect.objectContaining({
          principal: mockPrincipal,
          resolvedTenantId: mockPrincipal.tenantId,
        }),
        { id: expect.any(UUID) },
      );
    });

    it('returns 404 when attachment not found', async () => {
      useCases['attachment.delete'].handle.mockRejectedValue(
        new NotFoundError('Attachment not found'),
      );

      const attachmentId = new UUID();
      const res = await fastify.inject({
        method: 'DELETE',
        url: `/${attachmentId.attributes.value}`,
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(404);
    });

    it('returns 400 for invalid UUID format', async () => {
      const res = await fastify.inject({
        method: 'DELETE',
        url: '/invalid-uuid',
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(400);
    });
  });
});
