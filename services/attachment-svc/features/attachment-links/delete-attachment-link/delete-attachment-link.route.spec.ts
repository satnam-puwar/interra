import { buildAlwaysTrueAuthorizationService, type Principal } from '@intterra/authz';
import { fastifyAuthz, type AppTokenPayload } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  buildMockMediator,
  buildMockedRuntimeUseCases,
  createMockPrincipal,
  createMockUserPayload,
} from '@src/tests/fixtures';
import type { FastifyInstance } from 'fastify';
import type { MockedObject } from 'vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyTestServer } from '../../../tests/server-factory';
import { deleteAttachmentLinkRoute } from './delete-attachment-link.route';
import type { AttachmentServiceMediator } from '@src/bootstrap';
import type { AllUseCases, UseCaseKey } from '@src/features/use-cases';
import { NotFoundError, BadValueError } from '@intterra/errors';

vi.mock('@intterra/http', async () => {
  const actual = await vi.importActual('@intterra/http');
  return {
    ...actual,
    getAuthenticatedUser: vi.fn(),
  };
});

describe('delete-attachment-link', () => {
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
    fastify.register(deleteAttachmentLinkRoute, {
      mediator,
    });
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  describe('DELETE /:attachmentId/links/:linkId', () => {
    it('should delete an attachment link successfully', async () => {
      const attachmentId = new UUID();
      const linkId = new UUID();

      // Mock the delete use case to succeed
      useCases['attachment-link.delete'].handle.mockResolvedValue(undefined);

      const response = await fastify.inject({
        method: 'DELETE',
        url: `/${attachmentId.attributes.value}/links/${linkId.attributes.value}`,
      });

      expect(response.statusCode).toBe(204);
      expect(response.body).toBe('');

      // Verify the use case was called with correct context and request
      expect(useCases['attachment-link.delete'].handle).toHaveBeenCalledWith(
        expect.objectContaining({
          principal: mockPrincipal,
          resolvedTenantId: mockPrincipal.tenantId,
          logger: expect.any(Object),
        }),
        {
          attachmentId: expect.any(UUID),
          linkId: expect.any(UUID),
        },
      );
    });

    it('should return 404 when link not found', async () => {
      const attachmentId = new UUID();
      const linkId = new UUID();

      useCases['attachment-link.delete'].handle.mockRejectedValue(
        new NotFoundError(`AttachmentLink with id ${linkId.attributes.value} not found`),
      );

      const response = await fastify.inject({
        method: 'DELETE',
        url: `/${attachmentId.attributes.value}/links/${linkId.attributes.value}`,
      });

      expect(response.statusCode).toBe(404);
    });

    it('should return 400 when link does not belong to attachment', async () => {
      const attachmentId = new UUID();
      const linkId = new UUID();

      useCases['attachment-link.delete'].handle.mockRejectedValue(
        new BadValueError(
          `AttachmentLink ${linkId.attributes.value} does not belong to attachment ${attachmentId.attributes.value}`,
        ),
      );

      const response = await fastify.inject({
        method: 'DELETE',
        url: `/${attachmentId.attributes.value}/links/${linkId.attributes.value}`,
      });

      expect(response.statusCode).toBe(400);
    });

    it('should return 400 for invalid attachmentId', async () => {
      const linkId = new UUID();

      const response = await fastify.inject({
        method: 'DELETE',
        url: `/invalid-uuid/links/${linkId.attributes.value}`,
      });

      expect(response.statusCode).toBe(400);
    });

    it('should return 400 for invalid linkId', async () => {
      const attachmentId = new UUID();

      const response = await fastify.inject({
        method: 'DELETE',
        url: `/${attachmentId.attributes.value}/links/invalid-uuid`,
      });

      expect(response.statusCode).toBe(400);
    });
  });
});
