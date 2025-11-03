import multipart from '@fastify/multipart';
import { buildAlwaysTrueAuthorizationService, type Principal } from '@intterra/authz';
import type { AppTokenPayload } from '@intterra/http';
import { fastifyAuthz } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { AttachmentServiceMediator } from '@src/bootstrap';
import type { AllUseCases, UseCaseKey } from '@src/features/use-cases';
import {
  buildMockMediator,
  buildMockedRuntimeUseCases,
  createMockAttachment,
  createMockPrincipal,
  createMockUserPayload,
  tenant1Id,
  user1Id,
} from '@src/tests/fixtures';
import type { FastifyInstance } from 'fastify';
import type { MockedObject } from 'vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyTestServer } from '../../../tests/server-factory';
import { getAttachmentRoute } from './get-attachment.route';

describe('get-attachment route', () => {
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
    fastify.register(getAttachmentRoute, { mediator });
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  describe('GET /:id', () => {
    it('returns attachment metadata by id', async () => {
      const mockAttachment = createMockAttachment();
      useCases['attachment.get'].handle.mockResolvedValue(mockAttachment);

      const res = await fastify.inject({
        method: 'GET',
        url: `/${mockAttachment.id.attributes.value}`,
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(200);
      expect(useCases['attachment.get'].handle).toHaveBeenCalledWith(
        expect.objectContaining({
          principal: mockPrincipal,
          resolvedTenantId: mockPrincipal.tenantId,
        }),
        { id: expect.any(UUID) },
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
      useCases['attachment.get'].handle.mockResolvedValue(null);

      const attachmentId = new UUID();
      const res = await fastify.inject({
        method: 'GET',
        url: `/${attachmentId.attributes.value}`,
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
        url: '/invalid-uuid',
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
      useCases['attachment.get'].handle.mockResolvedValue(mockAttachment);

      const endpoints = [{ method: 'GET', url: `/${mockAttachment.id.attributes.value}` }];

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
      useCases['attachment.get'].handle.mockRejectedValue(new Error('Database connection error'));

      const attachmentId = new UUID();
      const res = await fastify.inject({
        method: 'GET',
        url: `/${attachmentId.attributes.value}`,
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(500);
    });
  });
});
