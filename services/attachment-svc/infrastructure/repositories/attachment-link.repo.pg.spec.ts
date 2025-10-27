import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { Kysely } from 'kysely';
import { PostgresDialect } from 'kysely';
import { CamelCasePlugin } from 'kysely';
import { Pool } from 'pg';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Principal } from '@intterra/authz';
import { setupDatabaseSnapshot } from '@infrastructure/database/db-testcontainer';
import { PgAttachmentLinkRepository } from './attachment-link.repo.pg';
import { PgAttachmentRepository } from './attachment.repo.pg';
import type { AttachmentDatabase } from '@infrastructure/database/database';
import type { CreateAttachmentLinkRequest } from '@domain/entities/attachment-link.entity';
import type { CreateAttachmentRequest } from '@domain/entities/attachment.entity';

describe('PgAttachmentLinkRepository ', () => {
  let db: Kysely<AttachmentDatabase>;
  let linkRepo: PgAttachmentLinkRepository;
  let attachmentRepo: PgAttachmentRepository;
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'];

  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
    ({ pgContainer } = snapshot);
  }, 60000);

  const systemUserId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
  const testTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d480';

  afterAll(async () => {
    await pgContainer.stop();
  });

  afterEach(async () => {
    await db.destroy();
  });

  beforeEach(async () => {
    await pgContainer.restoreSnapshot();
    db = new Kysely<AttachmentDatabase>({
      dialect: new PostgresDialect({
        pool: new Pool(snapshot.connectionConfig),
      }),
      plugins: [new CamelCasePlugin()],
    });
    linkRepo = new PgAttachmentLinkRepository(db);
    attachmentRepo = new PgAttachmentRepository(db);
  });

  function createMockPrincipal(): Principal {
    return {
      userId: new UUID(systemUserId),
      tenantId: new UUID(testTenantId),
      authenticated: true,
    } as Principal;
  }

  function createMockAttachmentRequest(
    overrides?: Partial<CreateAttachmentRequest & { storageUri: string; fileHash: string }>,
  ): CreateAttachmentRequest & { storageUri: string; fileHash: string } {
    const buffer = Buffer.from('test file content');
    return {
      tenantId: new UUID(testTenantId),
      fileName: 'test-file.pdf',
      fileDescription: 'Test file description',
      fileBuffer: buffer,
      contentType: 'application/pdf',
      createdBy: new UUID(systemUserId),
      storageUri: 'blob://container/test-file.pdf',
      fileHash: 'abc123hash',
      ...overrides,
    };
  }

  function createMockLinkRequest(
    attachmentId: UUID,
    overrides?: Partial<CreateAttachmentLinkRequest>,
  ): CreateAttachmentLinkRequest {
    return {
      tenantId: new UUID(testTenantId),
      attachmentId,
      entityType: 'incident',
      entityId: new UUID(),
      metadata: { category: 'evidence' },
      createdBy: new UUID(systemUserId),
      ...overrides,
    };
  }

  describe('create', () => {
    it('should create a new attachment link', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const linkRequest = createMockLinkRequest(attachment.id);
      const link = await linkRepo.create(linkRequest, principal);

      expect(link.id).toBeInstanceOf(UUID);
      expect(link.attributes.tenantId.attributes.value).toBe(testTenantId);
      expect(link.attributes.attachmentId.attributes.value).toBe(attachment.id.attributes.value);
      expect(link.attributes.entityType).toBe('incident');
      expect(link.attributes.entityId).toBeInstanceOf(UUID);
      expect(link.attributes.metadata).toEqual({ category: 'evidence' });
      expect(link.createdBy.attributes.value).toBe(systemUserId);
      expect(link.updatedBy.attributes.value).toBe(systemUserId);
      expect(link.attributes.version).toBe(1);
      expect(link.isDeleted).toBe(false);
      expect(link.createdAt).toBeInstanceOf(Date);
      expect(link.updatedAt).toBeInstanceOf(Date);
    });

    it('should create link with null metadata', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const linkRequest = createMockLinkRequest(attachment.id, { metadata: null });
      const link = await linkRepo.create(linkRequest, principal);

      expect(link.attributes.metadata).toEqual({});
    });

    it('should create link with empty metadata object', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const linkRequest = createMockLinkRequest(attachment.id, { metadata: {} });
      const link = await linkRepo.create(linkRequest, principal);

      expect(link.attributes.metadata).toEqual({});
    });

    it('should create link with complex metadata', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const complexMetadata = {
        category: 'evidence',
        tags: ['fire', 'emergency'],
        location: { lat: 37.7749, lng: -122.4194 },
        timestamp: '2025-10-21T12:00:00Z',
        priority: 1,
      };

      const linkRequest = createMockLinkRequest(attachment.id, { metadata: complexMetadata });
      const link = await linkRepo.create(linkRequest, principal);

      expect(link.attributes.metadata).toEqual(complexMetadata);
    });

    it('should handle different entity types', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const entityTypes = ['incident', 'user', 'report', 'asset'];

      for (const entityType of entityTypes) {
        const linkRequest = createMockLinkRequest(attachment.id, { entityType });
        const link = await linkRepo.create(linkRequest, principal);

        expect(link.attributes.entityType).toBe(entityType);
      }
    });

    it('should create multiple links to same attachment', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const link1 = await linkRepo.create(
        createMockLinkRequest(attachment.id, { entityType: 'incident' }),
        principal,
      );

      const link2 = await linkRepo.create(
        createMockLinkRequest(attachment.id, { entityType: 'report' }),
        principal,
      );

      expect(link1.attributes.attachmentId.attributes.value).toBe(attachment.id.attributes.value);
      expect(link2.attributes.attachmentId.attributes.value).toBe(attachment.id.attributes.value);
      expect(link1.id.attributes.value).not.toBe(link2.id.attributes.value);
    });
  });

  describe('findById', () => {
    it('should find link by id', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const linkRequest = createMockLinkRequest(attachment.id);
      const created = await linkRepo.create(linkRequest, principal);

      const found = await linkRepo.findById(created.id, principal);

      expect(found).not.toBeNull();
      expect(found?.id.attributes.value).toBe(created.id.attributes.value);
      expect(found?.attributes.attachmentId.attributes.value).toBe(attachment.id.attributes.value);
      expect(found?.attributes.entityType).toBe(created.attributes.entityType);
    });

    it('should return null for non-existent id', async () => {
      const principal = createMockPrincipal();
      const nonExistentId = new UUID();

      const found = await linkRepo.findById(nonExistentId, principal);

      expect(found).toBeNull();
    });

    it('should not return deleted links', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const linkRequest = createMockLinkRequest(attachment.id);
      const created = await linkRepo.create(linkRequest, principal);

      await linkRepo.delete(created.id, principal);

      const found = await linkRepo.findById(created.id, principal);

      expect(found).toBeNull();
    });

    it('should return correct instance types', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const linkRequest = createMockLinkRequest(attachment.id);
      const created = await linkRepo.create(linkRequest, principal);

      const found = await linkRepo.findById(created.id, principal);

      expect(found?.id).toBeInstanceOf(UUID);
      expect(found?.attributes.tenantId).toBeInstanceOf(UUID);
      expect(found?.attributes.attachmentId).toBeInstanceOf(UUID);
      expect(found?.attributes.entityId).toBeInstanceOf(UUID);
      expect(found?.createdBy).toBeInstanceOf(UUID);
      expect(found?.updatedBy).toBeInstanceOf(UUID);
      expect(found?.createdAt).toBeInstanceOf(Date);
      expect(found?.updatedAt).toBeInstanceOf(Date);
    });
  });

  describe('findByEntity', () => {
    it('should find all links for an entity', async () => {
      const principal = createMockPrincipal();
      const entityId = new UUID();

      // Create multiple attachments and link them to the same entity
      for (let i = 0; i < 3; i++) {
        const attachmentRequest = createMockAttachmentRequest({ fileHash: `hash-${i}` });
        const attachment = await attachmentRepo.create(attachmentRequest, principal);

        const linkRequest = createMockLinkRequest(attachment.id, {
          entityType: 'incident',
          entityId,
        });
        await linkRepo.create(linkRequest, principal);
      }

      const links = await linkRepo.findByEntity(
        'incident',
        entityId,
        new UUID(testTenantId),
        principal,
      );

      expect(links.length).toBe(3);
      expect(links.every(l => l.attributes.entityType === 'incident')).toBe(true);
      expect(
        links.every(l => l.attributes.entityId.attributes.value === entityId.attributes.value),
      ).toBe(true);
    });

    it('should return empty array when no links exist', async () => {
      const principal = createMockPrincipal();
      const nonExistentEntityId = new UUID();

      const links = await linkRepo.findByEntity(
        'incident',
        nonExistentEntityId,
        new UUID(testTenantId),
        principal,
      );

      expect(links).toEqual([]);
    });

    it('should filter by entity type', async () => {
      const principal = createMockPrincipal();
      const entityId = new UUID();

      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      await linkRepo.create(
        createMockLinkRequest(attachment.id, { entityType: 'incident', entityId }),
        principal,
      );

      const incidentLinks = await linkRepo.findByEntity(
        'incident',
        entityId,
        new UUID(testTenantId),
        principal,
      );

      expect(incidentLinks.length).toBe(1);

      const reportLinks = await linkRepo.findByEntity(
        'report',
        entityId,
        new UUID(testTenantId),
        principal,
      );

      expect(reportLinks.length).toBe(0);
    });

    it('should not return links from different tenant', async () => {
      const principal = createMockPrincipal();
      const entityId = new UUID();

      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const linkRequest = createMockLinkRequest(attachment.id, { entityId });
      await linkRepo.create(linkRequest, principal);

      const differentTenantId = new UUID();
      const links = await linkRepo.findByEntity('incident', entityId, differentTenantId, principal);

      expect(links).toEqual([]);
    });

    it('should not return deleted links', async () => {
      const principal = createMockPrincipal();
      const entityId = new UUID();

      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const linkRequest = createMockLinkRequest(attachment.id, { entityId });
      const created = await linkRepo.create(linkRequest, principal);

      await linkRepo.delete(created.id, principal);

      const links = await linkRepo.findByEntity(
        'incident',
        entityId,
        new UUID(testTenantId),
        principal,
      );

      expect(links).toEqual([]);
    });

    it('should sort by createdAt descending', async () => {
      const principal = createMockPrincipal();
      const entityId = new UUID();

      // Create links with slight delays
      for (let i = 0; i < 3; i++) {
        const attachmentRequest = createMockAttachmentRequest({ fileHash: `hash-${i}` });
        const attachment = await attachmentRepo.create(attachmentRequest, principal);

        const linkRequest = createMockLinkRequest(attachment.id, { entityId });
        await linkRepo.create(linkRequest, principal);

        if (i < 2) {
          await new Promise(resolve => setTimeout(resolve, 10));
        }
      }

      const links = await linkRepo.findByEntity(
        'incident',
        entityId,
        new UUID(testTenantId),
        principal,
      );

      expect(links.length).toBe(3);
      // Verify descending order
      for (let i = 1; i < links.length; i++) {
        expect(links[i].createdAt.getTime()).toBeLessThanOrEqual(links[i - 1].createdAt.getTime());
      }
    });
  });

  describe('findByAttachment', () => {
    it('should find all links for an attachment', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      // Create multiple links to the same attachment
      for (let i = 0; i < 3; i++) {
        const linkRequest = createMockLinkRequest(attachment.id, {
          entityType: 'incident',
          entityId: new UUID(),
        });
        await linkRepo.create(linkRequest, principal);
      }

      const links = await linkRepo.findByAttachment(attachment.id, principal);

      expect(links.length).toBe(3);
      expect(
        links.every(
          l => l.attributes.attachmentId.attributes.value === attachment.id.attributes.value,
        ),
      ).toBe(true);
    });

    it('should return empty array when no links exist', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const links = await linkRepo.findByAttachment(attachment.id, principal);

      expect(links).toEqual([]);
    });

    it('should not return deleted links', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const linkRequest = createMockLinkRequest(attachment.id);
      const created = await linkRepo.create(linkRequest, principal);

      await linkRepo.delete(created.id, principal);

      const links = await linkRepo.findByAttachment(attachment.id, principal);

      expect(links).toEqual([]);
    });

    it('should return links with different entity types', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      await linkRepo.create(
        createMockLinkRequest(attachment.id, { entityType: 'incident' }),
        principal,
      );

      await linkRepo.create(
        createMockLinkRequest(attachment.id, { entityType: 'report' }),
        principal,
      );

      const links = await linkRepo.findByAttachment(attachment.id, principal);

      expect(links.length).toBe(2);
      const entityTypes = links.map(l => l.attributes.entityType);
      expect(entityTypes).toContain('incident');
      expect(entityTypes).toContain('report');
    });
  });

  describe('delete', () => {
    it('should soft delete a link', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const linkRequest = createMockLinkRequest(attachment.id);
      const created = await linkRepo.create(linkRequest, principal);

      await linkRepo.delete(created.id, principal);

      const found = await linkRepo.findById(created.id, principal);
      expect(found).toBeNull();
    });

    it('should increment version on soft delete', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const linkRequest = createMockLinkRequest(attachment.id);
      const created = await linkRepo.create(linkRequest, principal);

      await linkRepo.delete(created.id, principal);

      const result = await db
        .selectFrom('attachment.attachment_links')
        .selectAll()
        .where('id', '=', created.id.attributes.value)
        .executeTakeFirst();

      expect(result?.isDeleted).toBe(true);
      expect(result?.version).toBe(2);
    });

    it('should update updatedBy on soft delete', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const linkRequest = createMockLinkRequest(attachment.id);
      const created = await linkRepo.create(linkRequest, principal);

      await linkRepo.delete(created.id, principal);

      const result = await db
        .selectFrom('attachment.attachment_links')
        .selectAll()
        .where('id', '=', created.id.attributes.value)
        .executeTakeFirst();

      expect(result?.updatedBy).toBe(systemUserId);
    });

    it('should update updatedAt on soft delete', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const linkRequest = createMockLinkRequest(attachment.id);
      const created = await linkRepo.create(linkRequest, principal);

      await new Promise(resolve => setTimeout(resolve, 10));

      await linkRepo.delete(created.id, principal);

      const result = await db
        .selectFrom('attachment.attachment_links')
        .selectAll()
        .where('id', '=', created.id.attributes.value)
        .executeTakeFirst();

      expect(result?.updatedAt).toBeInstanceOf(Date);
      expect(new Date(result!.updatedAt).getTime()).toBeGreaterThan(created.createdAt.getTime());
    });
  });

  describe('data integrity', () => {
    it('should maintain referential integrity with attachments', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const linkRequest = createMockLinkRequest(attachment.id);
      const link = await linkRepo.create(linkRequest, principal);

      // Verify the link references the correct attachment
      const foundLink = await linkRepo.findById(link.id, principal);
      expect(foundLink?.attributes.attachmentId.attributes.value).toBe(
        attachment.id.attributes.value,
      );

      // Verify the attachment can be found
      const foundAttachment = await attachmentRepo.findById(attachment.id, principal);
      expect(foundAttachment).not.toBeNull();
    });

    it('should handle concurrent link creations', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const creates = Array.from({ length: 5 }, async (_, i) => {
        const linkRequest = createMockLinkRequest(attachment.id, {
          entityId: new UUID(),
          metadata: { index: i },
        });
        return linkRepo.create(linkRequest, principal);
      });

      const links = await Promise.all(creates);

      expect(links.length).toBe(5);
      const ids = links.map(l => l.id.attributes.value);
      const uniqueIds = new Set(ids);
      expect(uniqueIds.size).toBe(5);
    });
  });

  describe('edge cases', () => {
    it('should handle very long entity type strings', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const longEntityType = 'a'.repeat(100);
      const linkRequest = createMockLinkRequest(attachment.id, { entityType: longEntityType });

      const link = await linkRepo.create(linkRequest, principal);

      expect(link.attributes.entityType).toBe(longEntityType);
      expect(link.attributes.entityType.length).toBe(100);
    });

    it('should handle metadata with special characters', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const specialMetadata = {
        description: 'Test with "quotes" and \'apostrophes\'',
        unicode: '测试 🔥 データ',
        escaped: 'Line 1\nLine 2\tTabbed',
      };

      const linkRequest = createMockLinkRequest(attachment.id, { metadata: specialMetadata });
      const link = await linkRepo.create(linkRequest, principal);

      expect(link.attributes.metadata).toEqual(specialMetadata);
    });

    it('should handle large metadata objects', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const largeMetadata = {
        data: Array.from({ length: 100 }, (_, i) => ({
          id: i,
          value: `item-${i}`,
          timestamp: new Date().toISOString(),
        })),
      };

      const linkRequest = createMockLinkRequest(attachment.id, { metadata: largeMetadata });
      const link = await linkRepo.create(linkRequest, principal);

      expect(link.attributes.metadata).toEqual(largeMetadata);
      expect((link.attributes.metadata as typeof largeMetadata).data.length).toBe(100);
    });

    it('should preserve exact timestamp values', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const linkRequest = createMockLinkRequest(attachment.id);
      const created = await linkRepo.create(linkRequest, principal);

      const found = await linkRepo.findById(created.id, principal);

      expect(found?.createdAt.getTime()).toBe(created.createdAt.getTime());
      expect(found?.updatedAt.getTime()).toBe(created.updatedAt.getTime());
    });

    it('should handle metadata stored as JSON string in database', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const metadata = { category: 'test', priority: 'high' };
      const linkRequest = createMockLinkRequest(attachment.id, { metadata });
      const created = await linkRepo.create(linkRequest, principal);

      // Manually update metadata as a JSON string to simulate certain driver behaviors
      await db
        .updateTable('attachment.attachment_links')
        .set({ metadata: JSON.stringify(metadata) as any })
        .where('id', '=', created.id.attributes.value)
        .execute();

      // Fetch the link - should parse the JSON string correctly
      const found = await linkRepo.findById(created.id, principal);

      expect(found?.attributes.metadata).toEqual(metadata);
    });

    it('should handle metadata as null', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const linkRequest = createMockLinkRequest(attachment.id, { metadata: { test: 'data' } });
      const created = await linkRepo.create(linkRequest, principal);

      // Manually update metadata to null
      await db
        .updateTable('attachment.attachment_links')
        .set({ metadata: null })
        .where('id', '=', created.id.attributes.value)
        .execute();

      // Should return empty object when metadata is null
      const found = await linkRepo.findById(created.id, principal);

      expect(found?.attributes.metadata).toEqual({});
    });
  });

  describe('query operations', () => {
    it('should handle entity with no attachments', async () => {
      const principal = createMockPrincipal();
      const entityId = new UUID();

      const links = await linkRepo.findByEntity(
        'incident',
        entityId,
        new UUID(testTenantId),
        principal,
      );

      expect(links).toEqual([]);
    });

    it('should handle attachment with no links', async () => {
      const principal = createMockPrincipal();
      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const links = await linkRepo.findByAttachment(attachment.id, principal);

      expect(links).toEqual([]);
    });

    it('should distinguish links by tenant', async () => {
      const principal = createMockPrincipal();
      const entityId = new UUID();

      const attachmentRequest = createMockAttachmentRequest();
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      const linkRequest = createMockLinkRequest(attachment.id, { entityId });
      await linkRepo.create(linkRequest, principal);

      // Query with correct tenant
      const correctTenantLinks = await linkRepo.findByEntity(
        'incident',
        entityId,
        new UUID(testTenantId),
        principal,
      );
      expect(correctTenantLinks.length).toBe(1);

      // Query with different tenant
      const wrongTenantLinks = await linkRepo.findByEntity(
        'incident',
        entityId,
        new UUID(),
        principal,
      );
      expect(wrongTenantLinks.length).toBe(0);
    });
  });
});
