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
  createMockAttachmentLink,
  createMockPrincipal,
  createMockUserPayload,
  tenant1Id,
  user1Id,
} from '@src/tests/fixtures';
import type { FastifyInstance } from 'fastify';
import type { MockedObject } from 'vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyTestServer } from '../../../tests/server-factory';
import { createAttachmentRoute } from './create-attachment.route';

describe('create-attachment route', () => {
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
    fastify.register(createAttachmentRoute, { mediator });
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  describe('POST /', () => {
    it('uploads a file and creates an attachment without link', async () => {
      const mockAttachment = createMockAttachment();
      useCases['attachment.create'].handle.mockResolvedValue({
        attachment: mockAttachment,
      });

      // Create FormData for multipart upload
      const form = new FormData();
      form.append('fileName', 'test.pdf');
      form.append('fileDescription', 'Test description');
      form.append('file', new Blob(['test content'], { type: 'application/pdf' }), 'test.pdf');

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
        payload: form as any,
      });

      expect(res.statusCode).toBe(201);
      expect(useCases['attachment.create'].handle).toHaveBeenCalledTimes(1);

      const body = JSON.parse(res.body);
      expect(body.attachment).toMatchObject({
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
      expect(body.link).toBeUndefined();
    });

    it('uploads a file and creates an attachment with link', async () => {
      const mockAttachment = createMockAttachment();
      const mockLink = createMockAttachmentLink();

      useCases['attachment.create'].handle.mockResolvedValue({
        attachment: mockAttachment,
        link: mockLink,
      });

      const entityId = new UUID();
      const form = new FormData();
      form.append('fileName', 'test.pdf');
      form.append('entityType', 'incident');
      form.append('entityId', entityId.attributes.value);
      form.append('linkMetadata', JSON.stringify({ priority: 'high' }));
      form.append('file', new Blob(['test content'], { type: 'application/pdf' }), 'test.pdf');

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
        payload: form as any,
      });

      expect(res.statusCode).toBe(201);
      expect(useCases['attachment.create'].handle).toHaveBeenCalledTimes(1);

      const body = JSON.parse(res.body);
      expect(body.attachment).toBeDefined();
      expect(body.link).toMatchObject({
        id: mockLink.id.attributes.value,
        attributes: {
          tenantId: mockLink.attributes.tenantId.attributes.value,
          attachmentId: mockLink.attributes.attachmentId.attributes.value,
          entityType: mockLink.attributes.entityType,
          entityId: mockLink.attributes.entityId.attributes.value,
          metadata: mockLink.attributes.metadata,
        },
      });
    });

    it('returns 400 when no file is uploaded', async () => {
      const form = new FormData();
      form.append('fileName', 'test.pdf');

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
        payload: form as any,
      });

      expect(res.statusCode).toBe(400);
      expect(JSON.parse(res.body)).toMatchObject({
        error: 'Bad Request',
        message: 'No file uploaded',
      });
    });

    it('returns 400 when fileName is missing', async () => {
      const form = new FormData();
      form.append('file', new Blob(['test content'], { type: 'application/pdf' }), 'test.pdf');

      const res = await fastify.inject({
        method: 'POST',
        url: '/',
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
        payload: form as any,
      });

      expect(res.statusCode).toBe(400);
      expect(JSON.parse(res.body)).toMatchObject({
        error: 'Bad Request',
        message: 'fileName is required',
      });
    });
  });
});
