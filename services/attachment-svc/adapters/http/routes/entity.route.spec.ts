import type { IAttachmentLinkService, IAttachmentService } from '@domain/interfaces';
import { buildAlwaysTrueAuthorizationService, type Principal } from '@intterra/authz';
import { fastifyAuthz, type AppTokenPayload } from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  createMockAttachment,
  createMockAttachmentLink,
  createMockPrincipal,
} from '@src/tests/fixtures';
import { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi, type MockedObject } from 'vitest';
import { buildFastifyTestServer } from '../tests/server-factory';
import { entityRoutes } from './entity.route';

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

vi.mock('@intterra/http', async () => {
  const actual = await vi.importActual('@intterra/http');
  return {
    ...actual,
    getAuthenticatedUser: vi.fn(),
  };
});

describe('entity routes', () => {
  let fastify: FastifyInstance;
  let attachmentService: MockedObject<IAttachmentService>;
  let attachmentLinkService: MockedObject<IAttachmentLinkService>;
  let mockUserPayload: AppTokenPayload;
  let mockPrincipal: Principal;

  beforeEach(async () => {
    // Create mocked service
    attachmentLinkService = {
      createAttachmentLink: vi.fn(),
      getAttachmentLinks: vi.fn(),
      getEntityAttachments: vi.fn(),
      removeAttachmentLink: vi.fn(),
    } as unknown as MockedObject<IAttachmentLinkService>;

    attachmentService = {
      createAttachment: vi.fn(),
      getAttachment: vi.fn(),
      generateDownloadUrl: vi.fn(),
      deleteAttachment: vi.fn(),
      searchAttachments: vi.fn(),
    } as unknown as MockedObject<IAttachmentService>;

    mockPrincipal = createMockPrincipal({ userId: user1Id, tenantId: tenant1Id });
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
    entityRoutes(fastify, attachmentService, attachmentLinkService);
    await fastify.ready();
  });

  afterEach(async () => {
    await fastify.close();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  describe('GET /entities/:entityType/:entityId/attachments', () => {
    it('should include downloadUrl and expiresAt when download options are specified', async () => {
      const entityId = new UUID();
      const attachment = createMockAttachment();
      const link = createMockAttachmentLink({ entityId, attachmentId: attachment.id });

      attachmentLinkService.getEntityAttachments.mockResolvedValue([{ attachment, links: [link] }]);
      attachmentService.generateDownloadUrl.mockResolvedValue({
        downloadUrl: 'https://storage/attachment.pdf?sig=abc',
        expiresAt: new Date('2025-10-27T11:30:00Z'),
        attachment,
      });

      const response = await fastify.inject({
        method: 'GET',
        url: `/entities/IncidentReport/${entityId.attributes.value}/attachments?generateLinks=true&expiresIn=1800&contentDisposition=inline`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.attachments[0].attachment.attributes.downloadUrl).toBe(
        'https://storage/attachment.pdf?sig=abc',
      );
      expect(body.attachments[0].attachment.attributes.expiresAt).toBe('2025-10-27T11:30:00.000Z');
      expect(attachmentService.generateDownloadUrl).toHaveBeenCalledWith(
        attachment.id,
        1800,
        'inline',
        mockPrincipal,
        mockPrincipal.tenantId,
      );
    });

    it('should include downloadUrl and expiresAt when generateLinks is true', async () => {
      const entityId = new UUID();
      const attachment = createMockAttachment();
      const link = createMockAttachmentLink({ entityId, attachmentId: attachment.id });

      attachmentLinkService.getEntityAttachments.mockResolvedValue([{ attachment, links: [link] }]);
      attachmentService.generateDownloadUrl.mockResolvedValue({
        downloadUrl: 'https://storage/attachment.pdf?sig=abc',
        expiresAt: new Date('2025-10-27T11:30:00Z'),
        attachment,
      });

      const response = await fastify.inject({
        method: 'GET',
        url: `/entities/IncidentReport/${entityId.attributes.value}/attachments?generateLinks=true`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.attachments[0].attachment.attributes.downloadUrl).toBe(
        'https://storage/attachment.pdf?sig=abc',
      );
      expect(body.attachments[0].attachment.attributes.expiresAt).toBe('2025-10-27T11:30:00.000Z');
      expect(attachmentService.generateDownloadUrl).toHaveBeenCalledWith(
        attachment.id,
        3600,
        'attachment',
        mockPrincipal,
        mockPrincipal.tenantId,
      );
    });

    it('should not include downloadUrl or expiresAt if download.generateLinks is not specified', async () => {
      const entityId = new UUID();
      const attachment = createMockAttachment();
      const link = createMockAttachmentLink({ entityId, attachmentId: attachment.id });

      attachmentLinkService.getEntityAttachments.mockResolvedValue([{ attachment, links: [link] }]);

      const response = await fastify.inject({
        method: 'GET',
        url: `/entities/IncidentReport/${entityId.attributes.value}/attachments`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.attachments[0].attachment.downloadUrl).toBeUndefined();
      expect(body.attachments[0].attachment.expiresAt).toBeUndefined();
      expect(attachmentService.generateDownloadUrl).not.toHaveBeenCalled();
    });

    it('should return all attachments for an entity', async () => {
      const entityId = new UUID();
      const attachment1 = createMockAttachment();
      const attachment2 = createMockAttachment();
      const link1 = createMockAttachmentLink({ entityId, attachmentId: attachment1.id });
      const link2 = createMockAttachmentLink({ entityId, attachmentId: attachment2.id });

      attachmentLinkService.getEntityAttachments.mockResolvedValue([
        { attachment: attachment1, links: [link1] },
        { attachment: attachment2, links: [link2] },
      ]);

      const response = await fastify.inject({
        method: 'GET',
        url: `/entities/IncidentReport/${entityId.attributes.value}/attachments`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.attachments).toHaveLength(2);
      expect(body.attachments[0].attachment.id).toBe(attachment1.id.attributes.value);
      expect(body.attachments[0].attachment.attributes.fileName).toBe('test.pdf');
      expect(body.attachments[0].links).toHaveLength(1);
      expect(body.attachments[0].links[0].id).toBe(link1.id.attributes.value);
      expect(body.attachments[1].attachment.id).toBe(attachment2.id.attributes.value);
      expect(attachmentLinkService.getEntityAttachments).toHaveBeenCalledWith(
        'IncidentReport',
        expect.any(UUID),
        mockPrincipal,
        mockPrincipal.tenantId,
      );
    });

    it('should return empty array when entity has no attachments', async () => {
      const entityId = new UUID();
      attachmentLinkService.getEntityAttachments.mockResolvedValue([]);

      const response = await fastify.inject({
        method: 'GET',
        url: `/entities/IncidentReport/${entityId.attributes.value}/attachments`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.attachments).toHaveLength(0);
      expect(body.attachments).toEqual([]);
    });

    it('should return 400 for invalid entityId format', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/entities/IncidentReport/invalid-uuid/attachments',
      });

      expect(response.statusCode).toBe(400);
    });

    it('should handle different entity types', async () => {
      const entityId = new UUID();
      attachmentLinkService.getEntityAttachments.mockResolvedValue([]);

      const response = await fastify.inject({
        method: 'GET',
        url: `/entities/MediaReport/${entityId.attributes.value}/attachments`,
      });

      expect(response.statusCode).toBe(200);
      expect(attachmentLinkService.getEntityAttachments).toHaveBeenCalledWith(
        'MediaReport',
        expect.any(UUID),
        mockPrincipal,
        mockPrincipal.tenantId,
      );
    });

    it('should include all attachment metadata fields', async () => {
      const entityId = new UUID();
      const attachment = createMockAttachment({
        fileName: 'report.pdf',
        fileDescription: 'Detailed incident report',
        fileSize: 2048,
        contentType: 'application/pdf',
      });
      const link = createMockAttachmentLink({ entityId, attachmentId: attachment.id });

      attachmentLinkService.getEntityAttachments.mockResolvedValue([{ attachment, links: [link] }]);

      const response = await fastify.inject({
        method: 'GET',
        url: `/entities/IncidentReport/${entityId.attributes.value}/attachments`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.attachments[0].attachment.attributes.fileName).toBe('report.pdf');
      expect(body.attachments[0].attachment.attributes.fileDescription).toBe(
        'Detailed incident report',
      );
      expect(body.attachments[0].attachment.attributes.fileSize).toBe(2048);
      expect(body.attachments[0].attachment.attributes.contentType).toBe('application/pdf');
      expect(body.attachments[0].attachment.attributes.version).toBe(1);
    });

    it('should handle null fileDescription', async () => {
      const entityId = new UUID();
      const attachment = createMockAttachment({ fileDescription: null });
      const link = createMockAttachmentLink({ entityId, attachmentId: attachment.id });

      attachmentLinkService.getEntityAttachments.mockResolvedValue([{ attachment, links: [link] }]);

      const response = await fastify.inject({
        method: 'GET',
        url: `/entities/IncidentReport/${entityId.attributes.value}/attachments`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.attachments[0].attachment.attributes.fileDescription).toBeUndefined();
    });

    it('should include link metadata', async () => {
      const entityId = new UUID();
      const attachment = createMockAttachment();
      const link = createMockAttachmentLink({
        entityId,
        attachmentId: attachment.id,
        metadata: { category: 'photo', importance: 'high' },
      });

      attachmentLinkService.getEntityAttachments.mockResolvedValue([{ attachment, links: [link] }]);

      const response = await fastify.inject({
        method: 'GET',
        url: `/entities/IncidentReport/${entityId.attributes.value}/attachments`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.attachments[0].links).toHaveLength(1);
      expect(body.attachments[0].links[0].attributes.metadata).toEqual({
        category: 'photo',
        importance: 'high',
      });
    });

    it('should handle entity type with special characters', async () => {
      const entityId = new UUID();
      attachmentLinkService.getEntityAttachments.mockResolvedValue([]);

      const response = await fastify.inject({
        method: 'GET',
        url: `/entities/User-Profile/${entityId.attributes.value}/attachments`,
      });

      expect(response.statusCode).toBe(200);
      expect(attachmentLinkService.getEntityAttachments).toHaveBeenCalledWith(
        'User-Profile',
        expect.any(UUID),
        mockPrincipal,
        mockPrincipal.tenantId,
      );
    });

    it('should group multiple links for the same attachment', async () => {
      const entityId = new UUID();
      const attachment = createMockAttachment();
      const link1 = createMockAttachmentLink({
        entityId,
        attachmentId: attachment.id,
        metadata: { category: 'evidence' },
      });
      const link2 = createMockAttachmentLink({
        entityId,
        attachmentId: attachment.id,
        metadata: { category: 'report' },
      });

      attachmentLinkService.getEntityAttachments.mockResolvedValue([
        { attachment, links: [link1, link2] },
      ]);

      const response = await fastify.inject({
        method: 'GET',
        url: `/entities/IncidentReport/${entityId.attributes.value}/attachments`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.attachments).toHaveLength(1);
      expect(body.attachments[0].attachment.id).toBe(attachment.id.attributes.value);
      expect(body.attachments[0].links).toHaveLength(2);
      expect(body.attachments[0].links[0].attributes.metadata).toEqual({ category: 'evidence' });
      expect(body.attachments[0].links[1].attributes.metadata).toEqual({ category: 'report' });
    });
  });

  describe('entity routes', () => {
    let fastify: FastifyInstance;
    let attachmentService: MockedObject<IAttachmentService>;
    let attachmentLinkService: MockedObject<IAttachmentLinkService>;
    let mockUserPayload: AppTokenPayload;
    let mockPrincipal: Principal;

    beforeEach(async () => {
      // Create mocked service
      attachmentLinkService = {
        createAttachmentLink: vi.fn(),
        getAttachmentLinks: vi.fn(),
        getEntityAttachments: vi.fn(),
        removeAttachmentLink: vi.fn(),
      } as unknown as MockedObject<IAttachmentLinkService>;

      attachmentService = {
        createAttachment: vi.fn(),
        getAttachment: vi.fn(),
        generateDownloadUrl: vi.fn(),
        deleteAttachment: vi.fn(),
        searchAttachments: vi.fn(),
      } as unknown as MockedObject<IAttachmentService>;

      mockPrincipal = createMockPrincipal({ userId: user1Id, tenantId: tenant1Id });
      mockUserPayload = createMockUserPayload();
      fastify = buildFastifyTestServer();
      fastify.addHook('preHandler', async (request, _) => {
        request.userPayload = mockUserPayload;
      });
      fastify.register(fastifyAuthz, {
        authorizationService: buildAlwaysTrueAuthorizationService(),
      });
      entityRoutes(fastify, attachmentService, attachmentLinkService);
      await fastify.ready();
    });

    afterEach(async () => {
      await fastify.close();
      vi.unstubAllEnvs();
      vi.clearAllMocks();
    });

    it('should return all attachments for an entity', async () => {
      const entityId = new UUID();
      const attachment1 = createMockAttachment();
      const attachment2 = createMockAttachment();
      const link1 = createMockAttachmentLink({ entityId, attachmentId: attachment1.id });
      const link2 = createMockAttachmentLink({ entityId, attachmentId: attachment2.id });
      attachmentLinkService.getEntityAttachments.mockResolvedValue([
        { attachment: attachment1, links: [link1] },
        { attachment: attachment2, links: [link2] },
      ]);
      const response = await fastify.inject({
        method: 'GET',
        url: `/entities/IncidentReport/${entityId.attributes.value}/attachments`,
      });
      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.attachments).toHaveLength(2);
      expect(body.attachments[0].attachment.id).toBe(attachment1.id.attributes.value);
      expect(body.attachments[0].attachment.attributes.fileName).toBe('test.pdf');
      expect(body.attachments[0].links).toHaveLength(1);
      expect(body.attachments[0].links[0].id).toBe(link1.id.attributes.value);
      expect(body.attachments[1].attachment.id).toBe(attachment2.id.attributes.value);
      expect(attachmentLinkService.getEntityAttachments).toHaveBeenCalledWith(
        'IncidentReport',
        expect.any(UUID),
        mockPrincipal,
        mockPrincipal.tenantId,
      );
    });

    it('should return empty array when entity has no attachments', async () => {
      const entityId = new UUID();
      attachmentLinkService.getEntityAttachments.mockResolvedValue([]);
      const response = await fastify.inject({
        method: 'GET',
        url: `/entities/IncidentReport/${entityId.attributes.value}/attachments`,
      });
      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.attachments).toHaveLength(0);
      expect(body.attachments).toEqual([]);
    });

    it('should return 400 for invalid entityId format', async () => {
      const response = await fastify.inject({
        method: 'GET',
        url: '/entities/IncidentReport/invalid-uuid/attachments',
      });
      expect(response.statusCode).toBe(400);
    });

    it('should handle different entity types', async () => {
      const entityId = new UUID();
      attachmentLinkService.getEntityAttachments.mockResolvedValue([]);
      const response = await fastify.inject({
        method: 'GET',
        url: `/entities/MediaReport/${entityId.attributes.value}/attachments`,
      });
      expect(response.statusCode).toBe(200);
      expect(attachmentLinkService.getEntityAttachments).toHaveBeenCalledWith(
        'MediaReport',
        expect.any(UUID),
        mockPrincipal,
        mockPrincipal.tenantId,
      );
    });

    it('should include all attachment metadata fields', async () => {
      const entityId = new UUID();
      const attachment = createMockAttachment({
        fileName: 'report.pdf',
        fileDescription: 'Detailed incident report',
        fileSize: 2048,
        contentType: 'application/pdf',
      });
      const link = createMockAttachmentLink({ entityId, attachmentId: attachment.id });
      attachmentLinkService.getEntityAttachments.mockResolvedValue([{ attachment, links: [link] }]);
      const response = await fastify.inject({
        method: 'GET',
        url: `/entities/IncidentReport/${entityId.attributes.value}/attachments`,
      });
      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.attachments[0].attachment.attributes.fileName).toBe('report.pdf');
      expect(body.attachments[0].attachment.attributes.fileDescription).toBe(
        'Detailed incident report',
      );
      expect(body.attachments[0].attachment.attributes.fileSize).toBe(2048);
      expect(body.attachments[0].attachment.attributes.contentType).toBe('application/pdf');
      expect(body.attachments[0].attachment.attributes.version).toBe(1);
    });

    it('should handle undefined fileDescription', async () => {
      const entityId = new UUID();
      const attachment = createMockAttachment({ fileDescription: 'to be deleted' });
      delete attachment.attributes.fileDescription;
      const link = createMockAttachmentLink({ entityId, attachmentId: attachment.id });
      attachmentLinkService.getEntityAttachments.mockResolvedValue([{ attachment, links: [link] }]);
      const response = await fastify.inject({
        method: 'GET',
        url: `/entities/IncidentReport/${entityId.attributes.value}/attachments`,
      });
      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.attachments[0].attachment.attributes.fileDescription).toBeUndefined();
    });

    it('should handle null fileDescription', async () => {
      const entityId = new UUID();
      const attachment = createMockAttachment({ fileDescription: null });
      const link = createMockAttachmentLink({ entityId, attachmentId: attachment.id });
      attachmentLinkService.getEntityAttachments.mockResolvedValue([{ attachment, links: [link] }]);
      const response = await fastify.inject({
        method: 'GET',
        url: `/entities/IncidentReport/${entityId.attributes.value}/attachments`,
      });
      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.attachments[0].attachment.attributes.fileDescription).toBeUndefined();
    });

    it('should include link metadata', async () => {
      const entityId = new UUID();
      const attachment = createMockAttachment();
      const link = createMockAttachmentLink({
        entityId,
        attachmentId: attachment.id,
        metadata: { category: 'photo', importance: 'high' },
      });
      attachmentLinkService.getEntityAttachments.mockResolvedValue([{ attachment, links: [link] }]);
      const response = await fastify.inject({
        method: 'GET',
        url: `/entities/IncidentReport/${entityId.attributes.value}/attachments`,
      });
      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.attachments[0].links).toHaveLength(1);
      expect(body.attachments[0].links[0].attributes.metadata).toEqual({
        category: 'photo',
        importance: 'high',
      });
    });

    it('should handle entity type with special characters', async () => {
      const entityId = new UUID();
      attachmentLinkService.getEntityAttachments.mockResolvedValue([]);
      const response = await fastify.inject({
        method: 'GET',
        url: `/entities/User-Profile/${entityId.attributes.value}/attachments`,
      });
      expect(response.statusCode).toBe(200);
      expect(attachmentLinkService.getEntityAttachments).toHaveBeenCalledWith(
        'User-Profile',
        expect.any(UUID),
        mockPrincipal,
        mockPrincipal.tenantId,
      );
    });

    it('should group multiple links for the same attachment', async () => {
      const entityId = new UUID();
      const attachment = createMockAttachment();
      const link1 = createMockAttachmentLink({
        entityId,
        attachmentId: attachment.id,
        metadata: { category: 'evidence' },
      });
      const link2 = createMockAttachmentLink({
        entityId,
        attachmentId: attachment.id,
        metadata: { category: 'report' },
      });
      attachmentLinkService.getEntityAttachments.mockResolvedValue([
        { attachment, links: [link1, link2] },
      ]);
      const response = await fastify.inject({
        method: 'GET',
        url: `/entities/IncidentReport/${entityId.attributes.value}/attachments`,
      });
      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.attachments).toHaveLength(1);
      expect(body.attachments[0].attachment.id).toBe(attachment.id.attributes.value);
      expect(body.attachments[0].links).toHaveLength(2);
      expect(body.attachments[0].links[0].attributes.metadata).toEqual({ category: 'evidence' });
      expect(body.attachments[0].links[1].attributes.metadata).toEqual({ category: 'report' });
    });
  });

  describe('Schema validation', () => {
    it('should validate response schema for GET /entities/:entityType/:entityId/attachments', async () => {
      const entityId = new UUID();
      const attachment = createMockAttachment();
      const link = createMockAttachmentLink({ entityId, attachmentId: attachment.id });

      attachmentLinkService.getEntityAttachments.mockResolvedValue([{ attachment, links: [link] }]);

      const response = await fastify.inject({
        method: 'GET',
        url: `/entities/IncidentReport/${entityId.attributes.value}/attachments`,
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('attachments');
      expect(Array.isArray(body.attachments)).toBe(true);
      expect(body.attachments[0]).toHaveProperty('attachment');
      expect(body.attachments[0]).toHaveProperty('links');
      expect(Array.isArray(body.attachments[0].links)).toBe(true);
      expect(body.attachments[0].attachment).toHaveProperty('id');
      expect(body.attachments[0].attachment).toHaveProperty('attributes');
      expect(body.attachments[0].attachment.attributes).toHaveProperty('fileName');
      expect(body.attachments[0].links[0]).toHaveProperty('id');
      expect(body.attachments[0].links[0]).toHaveProperty('attributes');
      expect(body.attachments[0].links[0].attributes).toHaveProperty('entityType');
    });
  });
});
