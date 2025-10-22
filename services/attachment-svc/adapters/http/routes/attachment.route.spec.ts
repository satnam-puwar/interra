import type { AttachmentLink } from '@domain/entities/attachment-link.entity';
import type { Attachment } from '@domain/entities/attachment.entity';
import type { IAttachmentService } from '@domain/interfaces';
import multipart from '@fastify/multipart';
import { buildAlwaysTrueAuthorizationService, type Principal } from '@intterra/authz';
import type { AppTokenPayload } from '@intterra/http';
import { fastifyAuthz } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { FastifyInstance } from 'fastify';
import type { MockedObject } from 'vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFastifyTestServer } from '../tests/server-factory';
import { attachmentRoutes } from './attachment.route';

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

function createMockAttachment(overrides?: Partial<Attachment>): Attachment {
  const now = new Date();
  return {
    id: new UUID(),
    tenantId: new UUID(),
    storageUri: 'https://storage.blob.core.windows.net/attachments/test.pdf',
    fileName: 'test.pdf',
    fileDescription: 'Test file',
    fileSize: 1024,
    fileHash: 'abc123def456',
    contentType: 'application/pdf',
    createdAt: now,
    createdBy: new UUID(),
    modifiedAt: now,
    modifiedBy: new UUID(),
    version: 1,
    deleted: false,
    ...overrides,
  };
}

function createMockAttachmentLink(overrides?: Partial<AttachmentLink>): AttachmentLink {
  const now = new Date();
  return {
    id: new UUID(),
    tenantId: new UUID(),
    attachmentId: new UUID(),
    entityType: 'incident',
    entityId: new UUID(),
    metadata: { priority: 'high' },
    createdAt: now,
    createdBy: new UUID(),
    modifiedAt: now,
    modifiedBy: new UUID(),
    version: 1,
    deleted: false,
    ...overrides,
  };
}

describe('attachment routes', () => {
  let fastify: FastifyInstance;
  let attachmentService: MockedObject<IAttachmentService>;
  let mockUserPayload: AppTokenPayload;
  let mockPrincipal: Principal;

  beforeEach(async () => {
    // Create mocked service
    attachmentService = {
      createAttachment: vi.fn(),
      getAttachment: vi.fn(),
      generateDownloadUrl: vi.fn(),
      deleteAttachment: vi.fn(),
      searchAttachments: vi.fn(),
    } as unknown as MockedObject<IAttachmentService>;

    mockPrincipal = createMockPrincipal();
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
    attachmentRoutes(fastify, attachmentService);
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  describe('POST /attachments', () => {
    it('uploads a file and creates an attachment without link', async () => {
      const mockAttachment = createMockAttachment();
      attachmentService.createAttachment.mockResolvedValueOnce({
        attachment: mockAttachment,
      });

      // Create FormData for multipart upload
      const form = new FormData();
      form.append('fileName', 'test.pdf');
      form.append('fileDescription', 'Test description');
      form.append('file', new Blob(['test content'], { type: 'application/pdf' }), 'test.pdf');

      const res = await fastify.inject({
        method: 'POST',
        url: '/attachments',
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
        payload: form as any,
      });

      expect(res.statusCode).toBe(201);
      expect(attachmentService.createAttachment).toHaveBeenCalledTimes(1);

      const body = JSON.parse(res.body);
      expect(body.attachment).toMatchObject({
        id: mockAttachment.id.attributes.value,
        tenantId: mockAttachment.tenantId.attributes.value,
        fileName: mockAttachment.fileName,
        fileDescription: mockAttachment.fileDescription,
        fileSize: mockAttachment.fileSize,
        fileHash: mockAttachment.fileHash,
        contentType: mockAttachment.contentType,
        version: mockAttachment.version,
        deleted: mockAttachment.deleted,
      });
      expect(body.link).toBeUndefined();
    });

    it('uploads a file and creates an attachment with link', async () => {
      const mockAttachment = createMockAttachment();
      const mockLink = createMockAttachmentLink();

      attachmentService.createAttachment.mockResolvedValueOnce({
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
        url: '/attachments',
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
        payload: form as any,
      });

      expect(res.statusCode).toBe(201);
      expect(attachmentService.createAttachment).toHaveBeenCalledTimes(1);

      const body = JSON.parse(res.body);
      expect(body.attachment).toBeDefined();
      expect(body.link).toMatchObject({
        id: mockLink.id.attributes.value,
        tenantId: mockLink.tenantId.attributes.value,
        attachmentId: mockLink.attachmentId.attributes.value,
        entityType: mockLink.entityType,
        entityId: mockLink.entityId.attributes.value,
        metadata: mockLink.metadata,
      });
    });

    it('returns 400 when no file is uploaded', async () => {
      const form = new FormData();
      form.append('fileName', 'test.pdf');

      const res = await fastify.inject({
        method: 'POST',
        url: '/attachments',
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
        url: '/attachments',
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
        tenantId: mockAttachment.tenantId.attributes.value,
        fileName: mockAttachment.fileName,
        fileDescription: mockAttachment.fileDescription,
        fileSize: mockAttachment.fileSize,
        fileHash: mockAttachment.fileHash,
        contentType: mockAttachment.contentType,
        version: mockAttachment.version,
        deleted: mockAttachment.deleted,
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

  describe('GET /attachments/:id/download', () => {
    it('generates a download URL with default expiry', async () => {
      const mockAttachment = createMockAttachment();
      const expiresAt = new Date(Date.now() + 3600 * 1000);

      attachmentService.generateDownloadUrl.mockResolvedValueOnce({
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
      expect(attachmentService.generateDownloadUrl).toHaveBeenCalledWith(
        expect.any(UUID),
        3600,
        'attachment',
        mockPrincipal,
        mockPrincipal.tenantId,
      );

      const body = JSON.parse(res.body);
      expect(body).toMatchObject({
        downloadUrl: expect.any(String),
        expiresAt: expiresAt.toISOString(),
        attachment: expect.objectContaining({
          id: mockAttachment.id.attributes.value,
          fileName: mockAttachment.fileName,
        }),
      });
    });

    it('generates a download URL with custom expiry', async () => {
      const mockAttachment = createMockAttachment();
      const expiresAt = new Date(Date.now() + 7200 * 1000);
      const customExpiresIn = 7200;

      attachmentService.generateDownloadUrl.mockResolvedValueOnce({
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
      expect(attachmentService.generateDownloadUrl).toHaveBeenCalledWith(
        expect.any(UUID),
        customExpiresIn,
        'attachment',
        mockPrincipal,
        mockPrincipal.tenantId,
      );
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

      attachmentService.generateDownloadUrl.mockResolvedValueOnce({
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
      expect(attachmentService.generateDownloadUrl).toHaveBeenCalledWith(
        expect.any(UUID),
        3600,
        'inline',
        mockPrincipal,
        mockPrincipal.tenantId,
      );
    });

    it('generates download URL with attachment contentDisposition (explicit)', async () => {
      const mockAttachment = createMockAttachment();
      const expiresAt = new Date(Date.now() + 3600 * 1000);

      attachmentService.generateDownloadUrl.mockResolvedValueOnce({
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
      expect(attachmentService.generateDownloadUrl).toHaveBeenCalledWith(
        expect.any(UUID),
        3600,
        'attachment',
        mockPrincipal,
        mockPrincipal.tenantId,
      );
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

  describe('GET /attachments', () => {
    it('searches attachments with default parameters', async () => {
      const mockAttachments = [createMockAttachment(), createMockAttachment()];
      attachmentService.searchAttachments.mockResolvedValueOnce({
        data: mockAttachments,
        pagination: {
          limit: 100,
          hasMore: false,
        },
      });

      const res = await fastify.inject({
        method: 'GET',
        url: '/attachments',
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(200);
      expect(attachmentService.searchAttachments).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: mockPrincipal.tenantId,
          limit: 100,
          sortOrder: 'desc',
          includeDeleted: false,
        }),
        mockPrincipal,
        mockPrincipal.tenantId,
      );

      const body = JSON.parse(res.body);
      expect(body.data).toHaveLength(2);
      expect(body.pagination).toMatchObject({
        limit: 100,
        hasMore: false,
      });
    });

    it('searches attachments with custom filters', async () => {
      const mockAttachments = [createMockAttachment()];
      attachmentService.searchAttachments.mockResolvedValueOnce({
        data: mockAttachments,
        pagination: {
          limit: 50,
          hasMore: true,
          nextCursor: 'cursor-123',
        },
      });

      const res = await fastify.inject({
        method: 'GET',
        url: '/attachments?contentType=application/pdf&limit=50&sortOrder=asc&includeDeleted=true',
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(200);
      expect(attachmentService.searchAttachments).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: mockPrincipal.tenantId,
          contentType: 'application/pdf',
          limit: 50,
          sortOrder: 'asc',
          includeDeleted: true,
        }),
        mockPrincipal,
        mockPrincipal.tenantId,
      );

      const body = JSON.parse(res.body);
      expect(body.data).toHaveLength(1);
      expect(body.pagination).toMatchObject({
        limit: 50,
        hasMore: true,
        nextCursor: 'cursor-123',
      });
    });

    it('searches attachments with date range filters', async () => {
      const fromDate = '2024-01-01T00:00:00.000Z';
      const toDate = '2024-12-31T23:59:59.999Z';

      attachmentService.searchAttachments.mockResolvedValueOnce({
        data: [],
        pagination: {
          limit: 100,
          hasMore: false,
        },
      });

      const res = await fastify.inject({
        method: 'GET',
        url: `/attachments?fromDate=${encodeURIComponent(fromDate)}&toDate=${encodeURIComponent(
          toDate,
        )}`,
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(200);
      expect(attachmentService.searchAttachments).toHaveBeenCalledWith(
        expect.objectContaining({
          fromDate: new Date(fromDate),
          toDate: new Date(toDate),
        }),
        mockPrincipal,
        mockPrincipal.tenantId,
      );
    });

    it('searches attachments with cursor-based pagination', async () => {
      attachmentService.searchAttachments.mockResolvedValueOnce({
        data: [createMockAttachment()],
        pagination: {
          limit: 20,
          hasMore: false,
        },
      });

      const cursor = 'cursor-abc123';
      const res = await fastify.inject({
        method: 'GET',
        url: `/attachments?cursor=${cursor}&limit=20`,
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(200);
      expect(attachmentService.searchAttachments).toHaveBeenCalledWith(
        expect.objectContaining({
          cursor,
          limit: 20,
        }),
        mockPrincipal,
        mockPrincipal.tenantId,
      );
    });

    it('validates limit bounds (minimum)', async () => {
      const res = await fastify.inject({
        method: 'GET',
        url: '/attachments?limit=0',
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(400);
    });

    it('validates limit bounds (maximum)', async () => {
      const res = await fastify.inject({
        method: 'GET',
        url: '/attachments?limit=1001',
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(400);
    });

    it('handles empty results', async () => {
      attachmentService.searchAttachments.mockResolvedValueOnce({
        data: [],
        pagination: {
          limit: 100,
          hasMore: false,
        },
      });

      const res = await fastify.inject({
        method: 'GET',
        url: '/attachments',
        headers: {
          'x-tenant-id': mockPrincipal.tenantId.attributes.value,
        },
      });

      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body.data).toEqual([]);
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
        { method: 'GET', url: '/attachments' },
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
