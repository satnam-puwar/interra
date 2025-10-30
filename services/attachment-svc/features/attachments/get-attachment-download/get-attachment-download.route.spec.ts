import multipart from '@fastify/multipart';
import { buildAlwaysTrueAuthorizationService, type Principal } from '@intterra/authz';
import type { AppTokenPayload } from '@intterra/http';
import { fastifyAuthz } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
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
import type { IGenerateDownloadUrlUseCase } from '../generate-download-url/generate-download-url.use-case';
import { buildGetAttachmentDownloadRoute } from './get-attachment-download.route';

describe('get-attachment-download route', () => {
  let fastify: FastifyInstance;
  let generateDownloadUrl: MockedObject<IGenerateDownloadUrlUseCase>;
  let mockUserPayload: AppTokenPayload;
  let mockPrincipal: Principal;

  beforeEach(async () => {
    // Create mocked service
    generateDownloadUrl = {
      execute: vi.fn(),
    } as unknown as MockedObject<IGenerateDownloadUrlUseCase>;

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
    buildGetAttachmentDownloadRoute(fastify, generateDownloadUrl);
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  describe('GET /attachments/:id/download', () => {
    it('generates a download URL with default expiry', async () => {
      const mockAttachment = createMockAttachment();
      const expiresAt = new Date(Date.now() + 3600 * 1000);

      generateDownloadUrl.execute.mockResolvedValueOnce({
        downloadUrl: 'https://storage.blob.core.windows.net/attachments/test.pdf?sas=token',
        expiresAt,
        attachment: mockAttachment,
      });

      const res = await fastify.inject({
        method: 'GET',
        url: `/attachments/${mockAttachment.id.attributes.value}/download`,
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(200);
      expect(generateDownloadUrl.execute).toHaveBeenCalledWith({
        id: expect.any(UUID),
        expiresInSeconds: 3600,
        contentDisposition: 'attachment',
        principal: mockPrincipal,
        tenantId: mockPrincipal.tenantId,
      });

      const body = JSON.parse(res.body);
      expect(body).toMatchObject({
        attachment: expect.objectContaining({
          id: mockAttachment.id.attributes.value,
          createdAt: mockAttachment.createdAt.toISOString(),
          createdBy: mockAttachment.createdBy.attributes.value,
          updatedAt: mockAttachment.updatedAt.toISOString(),
          updatedBy: mockAttachment.updatedBy.attributes.value,
          attributes: {
            contentType: mockAttachment.attributes.contentType,
            fileDescription: mockAttachment.attributes.fileDescription,
            fileHash: mockAttachment.attributes.fileHash,
            fileName: mockAttachment.attributes.fileName,
            fileSize: mockAttachment.attributes.fileSize,
            tenantId: mockAttachment.attributes.tenantId.attributes.value,
            version: mockAttachment.attributes.version,
            downloadUrl: 'https://storage.blob.core.windows.net/attachments/test.pdf?sas=token',
            expiresAt: expiresAt.toISOString(),
          },
        }),
      });
    });

    it('generates a download URL with custom expiry', async () => {
      const mockAttachment = createMockAttachment();
      const expiresAt = new Date(Date.now() + 7200 * 1000);
      const customExpiresIn = 7200;

      generateDownloadUrl.execute.mockResolvedValueOnce({
        downloadUrl: 'https://storage.blob.core.windows.net/attachments/test.pdf?sas=token',
        expiresAt,
        attachment: mockAttachment,
      });

      const res = await fastify.inject({
        method: 'GET',
        url: `/attachments/${mockAttachment.id.attributes.value}/download?expiresIn=${customExpiresIn}`,
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(200);
      expect(generateDownloadUrl.execute).toHaveBeenCalledWith({
        id: expect.any(UUID),
        expiresInSeconds: customExpiresIn,
        contentDisposition: 'attachment',
        principal: mockPrincipal,
        tenantId: mockPrincipal.tenantId,
      });
    });

    it('validates expiresIn range (minimum)', async () => {
      const mockAttachment = createMockAttachment();

      const res = await fastify.inject({
        method: 'GET',
        url: `/attachments/${mockAttachment.id.attributes.value}/download?expiresIn=30`,
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(400);
    });

    it('validates expiresIn range (maximum)', async () => {
      const mockAttachment = createMockAttachment();

      const res = await fastify.inject({
        method: 'GET',
        url: `/attachments/${mockAttachment.id.attributes.value}/download?expiresIn=90000`,
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(400);
    });

    it('generates download URL with inline contentDisposition', async () => {
      const mockAttachment = createMockAttachment();
      const expiresAt = new Date(Date.now() + 3600 * 1000);

      generateDownloadUrl.execute.mockResolvedValueOnce({
        downloadUrl: 'https://storage.blob.core.windows.net/attachments/test.pdf?sas=token',
        expiresAt,
        attachment: mockAttachment,
      });

      const res = await fastify.inject({
        method: 'GET',
        url: `/attachments/${mockAttachment.id.attributes.value}/download?contentDisposition=inline`,
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(200);
      expect(generateDownloadUrl.execute).toHaveBeenCalledWith({
        id: expect.any(UUID),
        expiresInSeconds: 3600,
        contentDisposition: 'inline',
        principal: mockPrincipal,
        tenantId: mockPrincipal.tenantId,
      });
    });

    it('generates download URL with attachment contentDisposition (explicit)', async () => {
      const mockAttachment = createMockAttachment();
      const expiresAt = new Date(Date.now() + 3600 * 1000);

      generateDownloadUrl.execute.mockResolvedValueOnce({
        downloadUrl: 'https://storage.blob.core.windows.net/attachments/test.pdf?sas=token',
        expiresAt,
        attachment: mockAttachment,
      });

      const res = await fastify.inject({
        method: 'GET',
        url: `/attachments/${mockAttachment.id.attributes.value}/download?contentDisposition=attachment`,
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(200);
      expect(generateDownloadUrl.execute).toHaveBeenCalledWith({
        id: expect.any(UUID),
        expiresInSeconds: 3600,
        contentDisposition: 'attachment',
        principal: mockPrincipal,
        tenantId: mockPrincipal.tenantId,
      });
    });

    it('rejects invalid contentDisposition value', async () => {
      const mockAttachment = createMockAttachment();

      const res = await fastify.inject({
        method: 'GET',
        url: `/attachments/${mockAttachment.id.attributes.value}/download?contentDisposition=invalid`,
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(400);
    });
  });
});
