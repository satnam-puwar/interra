import type { IAttachmentService } from '@domain/interfaces';
import multipart from '@fastify/multipart';
import { buildAlwaysTrueAuthorizationService, type Principal } from '@intterra/authz';
import type { AppTokenPayload } from '@intterra/http';
import { fastifyAuthz } from '@intterra/http';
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
import { buildSearchAttachmentsRoute } from './search-attachments.route';

describe('search-attachments route', () => {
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
    buildSearchAttachmentsRoute(fastify, attachmentService);
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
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

      const endpoints = [{ method: 'GET', url: '/attachments' }];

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
});
