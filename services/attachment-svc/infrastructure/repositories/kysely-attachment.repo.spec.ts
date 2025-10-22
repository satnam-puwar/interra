import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { Kysely } from 'kysely';
import { PostgresDialect } from 'kysely';
import { CamelCasePlugin } from 'kysely';
import { Pool } from 'pg';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Principal } from '@intterra/authz';
import { setupDatabaseSnapshot } from '@infrastructure/database/db-testcontainer';
import { KyselyAttachmentRepository } from './kysely-attachment.repo';
import type { AttachmentDatabase } from '@infrastructure/database/database';
import type { CreateAttachmentRequest } from '@domain/entities/attachment.entity';

describe('KyselyAttachmentRepository', () => {
  let db: Kysely<AttachmentDatabase>;
  let attachmentRepo: KyselyAttachmentRepository;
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
    attachmentRepo = new KyselyAttachmentRepository(db);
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

  describe('create', () => {
    it('should create a new attachment', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();

      const attachment = await attachmentRepo.create(request, principal);

      expect(attachment.id).toBeInstanceOf(UUID);
      expect(attachment.tenantId.attributes.value).toBe(testTenantId);
      expect(attachment.fileName).toBe('test-file.pdf');
      expect(attachment.fileDescription).toBe('Test file description');
      expect(attachment.fileSize).toBe(request.fileBuffer.length);
      expect(attachment.fileHash).toBe('abc123hash');
      expect(attachment.contentType).toBe('application/pdf');
      expect(attachment.storageUri).toBe('blob://container/test-file.pdf');
      expect(attachment.createdBy.attributes.value).toBe(systemUserId);
      expect(attachment.modifiedBy.attributes.value).toBe(systemUserId);
      expect(attachment.version).toBe(1);
      expect(attachment.deleted).toBe(false);
      expect(attachment.createdAt).toBeInstanceOf(Date);
      expect(attachment.modifiedAt).toBeInstanceOf(Date);
    });

    it('should create attachment with null description', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest({ fileDescription: null });

      const attachment = await attachmentRepo.create(request, principal);

      expect(attachment.fileDescription).toBeUndefined();
      expect(attachment.fileName).toBe('test-file.pdf');
    });

    it('should throw error when storageUri is missing', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      delete (request as Partial<typeof request>).storageUri;

      await expect(
        attachmentRepo.create(request as CreateAttachmentRequest, principal),
      ).rejects.toThrow('storageUri and fileHash must be set by caller before creating attachment');
    });

    it('should throw error when fileHash is missing', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      delete (request as Partial<typeof request>).fileHash;

      await expect(
        attachmentRepo.create(request as CreateAttachmentRequest, principal),
      ).rejects.toThrow('storageUri and fileHash must be set by caller before creating attachment');
    });

    it('should handle different content types', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest({
        contentType: 'image/jpeg',
        fileName: 'photo.jpg',
      });

      const attachment = await attachmentRepo.create(request, principal);

      expect(attachment.contentType).toBe('image/jpeg');
      expect(attachment.fileName).toBe('photo.jpg');
    });

    it('should handle large file sizes', async () => {
      const principal = createMockPrincipal();
      const largeBuffer = Buffer.alloc(10 * 1024 * 1024); // 10MB
      const request = createMockAttachmentRequest({
        fileBuffer: largeBuffer,
      });

      const attachment = await attachmentRepo.create(request, principal);

      expect(attachment.fileSize).toBe(10 * 1024 * 1024);
    });

    it('should handle special characters in filename', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest({
        fileName: 'test file (2023) - final [v2].pdf',
      });

      const attachment = await attachmentRepo.create(request, principal);

      expect(attachment.fileName).toBe('test file (2023) - final [v2].pdf');
    });

    it('should handle unicode characters in description', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest({
        fileDescription: '测试文件 📎 Tëst Fílé',
      });

      const attachment = await attachmentRepo.create(request, principal);

      expect(attachment.fileDescription).toBe('测试文件 📎 Tëst Fílé');
    });
  });

  describe('findById', () => {
    it('should find attachment by id', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request, principal);

      const found = await attachmentRepo.findById(created.id, principal);

      expect(found).not.toBeNull();
      expect(found?.id.attributes.value).toBe(created.id.attributes.value);
      expect(found?.fileName).toBe(created.fileName);
      expect(found?.fileHash).toBe(created.fileHash);
    });

    it('should return null for non-existent id', async () => {
      const principal = createMockPrincipal();
      const nonExistentId = new UUID();

      const found = await attachmentRepo.findById(nonExistentId, principal);

      expect(found).toBeNull();
    });

    it('should not return deleted attachments', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request, principal);

      await attachmentRepo.softDelete(created.id, principal);

      const found = await attachmentRepo.findById(created.id, principal);

      expect(found).toBeNull();
    });

    it('should return correct instance types', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request, principal);

      const found = await attachmentRepo.findById(created.id, principal);

      expect(found?.id).toBeInstanceOf(UUID);
      expect(found?.tenantId).toBeInstanceOf(UUID);
      expect(found?.createdBy).toBeInstanceOf(UUID);
      expect(found?.modifiedBy).toBeInstanceOf(UUID);
      expect(found?.createdAt).toBeInstanceOf(Date);
      expect(found?.modifiedAt).toBeInstanceOf(Date);
    });
  });

  describe('findByHash', () => {
    it('should find attachment by hash and tenant', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest({ fileHash: 'unique-hash-123' });
      await attachmentRepo.create(request, principal);

      const found = await attachmentRepo.findByHash(
        'unique-hash-123',
        new UUID(testTenantId),
        principal,
      );

      expect(found).not.toBeNull();
      expect(found?.fileHash).toBe('unique-hash-123');
      expect(found?.tenantId.attributes.value).toBe(testTenantId);
    });

    it('should return null for non-existent hash', async () => {
      const principal = createMockPrincipal();

      const found = await attachmentRepo.findByHash(
        'non-existent-hash',
        new UUID(testTenantId),
        principal,
      );

      expect(found).toBeNull();
    });

    it('should not return attachments from different tenant', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest({ fileHash: 'tenant-specific-hash' });
      await attachmentRepo.create(request, principal);

      const differentTenantId = new UUID();
      const found = await attachmentRepo.findByHash(
        'tenant-specific-hash',
        differentTenantId,
        principal,
      );

      expect(found).toBeNull();
    });

    it('should not return deleted attachments by hash', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest({ fileHash: 'deleted-hash' });
      const created = await attachmentRepo.create(request, principal);

      await attachmentRepo.softDelete(created.id, principal);

      const found = await attachmentRepo.findByHash(
        'deleted-hash',
        new UUID(testTenantId),
        principal,
      );

      expect(found).toBeNull();
    });
  });

  describe('update', () => {
    it('should update attachment description', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request, principal);

      const updated = await attachmentRepo.update(
        created.id,
        { fileDescription: 'Updated description' },
        principal,
      );

      expect(updated.fileDescription).toBe('Updated description');
      expect(updated.version).toBe(2);
      expect(updated.modifiedBy.attributes.value).toBe(systemUserId);
      expect(updated.id.attributes.value).toBe(created.id.attributes.value);
    });

    it('should update deleted flag', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request, principal);

      const updated = await attachmentRepo.update(created.id, { deleted: true }, principal);

      expect(updated.deleted).toBe(true);
      expect(updated.version).toBe(2);
    });

    it('should increment version on update', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request, principal);

      expect(created.version).toBe(1);

      const updated1 = await attachmentRepo.update(
        created.id,
        { fileDescription: 'First update' },
        principal,
      );
      expect(updated1.version).toBe(2);

      const updated2 = await attachmentRepo.update(
        updated1.id,
        { fileDescription: 'Second update' },
        principal,
      );
      expect(updated2.version).toBe(3);
    });

    it('should preserve immutable fields on update', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request, principal);

      const updated = await attachmentRepo.update(
        created.id,
        { fileDescription: 'New description' },
        principal,
      );

      expect(updated.fileName).toBe(created.fileName);
      expect(updated.fileHash).toBe(created.fileHash);
      expect(updated.storageUri).toBe(created.storageUri);
      expect(updated.fileSize).toBe(created.fileSize);
      expect(updated.contentType).toBe(created.contentType);
      expect(updated.createdAt.getTime()).toBe(created.createdAt.getTime());
      expect(updated.createdBy.attributes.value).toBe(created.createdBy.attributes.value);
    });

    it('should update modifiedAt timestamp', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request, principal);

      await new Promise(resolve => setTimeout(resolve, 10));

      const updated = await attachmentRepo.update(
        created.id,
        { fileDescription: 'Updated' },
        principal,
      );

      expect(updated.modifiedAt.getTime()).toBeGreaterThan(created.modifiedAt.getTime());
    });

    it('should throw error when updating non-existent attachment', async () => {
      const principal = createMockPrincipal();
      const nonExistentId = new UUID();

      await expect(
        attachmentRepo.update(nonExistentId, { fileDescription: 'Test' }, principal),
      ).rejects.toThrow();
    });
  });

  describe('softDelete', () => {
    it('should soft delete an attachment', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request, principal);

      await attachmentRepo.softDelete(created.id, principal);

      const found = await attachmentRepo.findById(created.id, principal);
      expect(found).toBeNull();
    });

    it('should increment version on soft delete', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request, principal);

      await attachmentRepo.softDelete(created.id, principal);

      // Query directly from database to verify deleted flag and version
      const result = await db
        .selectFrom('attachment.attachments')
        .selectAll()
        .where('id', '=', created.id.attributes.value)
        .executeTakeFirst();

      expect(result?.deleted).toBe(true);
      expect(result?.version).toBe(2);
    });

    it('should update modifiedBy on soft delete', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request, principal);

      await attachmentRepo.softDelete(created.id, principal);

      const result = await db
        .selectFrom('attachment.attachments')
        .selectAll()
        .where('id', '=', created.id.attributes.value)
        .executeTakeFirst();

      expect(result?.modifiedBy).toBe(systemUserId);
    });
  });

  describe('findMany', () => {
    beforeEach(async () => {
      const principal = createMockPrincipal();

      // Create multiple test attachments
      await attachmentRepo.create(
        createMockAttachmentRequest({
          fileName: 'doc1.pdf',
          contentType: 'application/pdf',
          fileHash: 'hash1',
        }),
        principal,
      );

      await attachmentRepo.create(
        createMockAttachmentRequest({
          fileName: 'image1.jpg',
          contentType: 'image/jpeg',
          fileHash: 'hash2',
        }),
        principal,
      );

      await attachmentRepo.create(
        createMockAttachmentRequest({
          fileName: 'doc2.pdf',
          contentType: 'application/pdf',
          fileHash: 'hash3',
        }),
        principal,
      );
    });

    it('should find all attachments for tenant', async () => {
      const principal = createMockPrincipal();

      const result = await attachmentRepo.findMany(
        {
          tenantId: new UUID(testTenantId),
          limit: 10,
          sortOrder: 'desc',
        },
        principal,
      );

      expect(result.data.length).toBe(3);
      expect(result.pagination.hasMore).toBe(false);
    });

    it('should filter by content type', async () => {
      const principal = createMockPrincipal();

      const result = await attachmentRepo.findMany(
        {
          tenantId: new UUID(testTenantId),
          contentType: 'application/pdf',
          limit: 10,
          sortOrder: 'desc',
        },
        principal,
      );

      expect(result.data.length).toBe(2);
      expect(result.data.every(a => a.contentType === 'application/pdf')).toBe(true);
    });

    it('should paginate results', async () => {
      const principal = createMockPrincipal();

      const firstPage = await attachmentRepo.findMany(
        {
          tenantId: new UUID(testTenantId),
          limit: 2,
          sortOrder: 'desc',
        },
        principal,
      );

      expect(firstPage.data.length).toBe(2);
      expect(firstPage.pagination.hasMore).toBe(true);
      expect(firstPage.pagination.nextCursor).toBeDefined();

      const secondPage = await attachmentRepo.findMany(
        {
          tenantId: new UUID(testTenantId),
          limit: 2,
          cursor: firstPage.pagination.nextCursor,
          sortOrder: 'desc',
        },
        principal,
      );

      expect(secondPage.data.length).toBe(1);
      expect(secondPage.pagination.hasMore).toBe(false);
    });

    it('should sort in ascending order', async () => {
      const principal = createMockPrincipal();

      const result = await attachmentRepo.findMany(
        {
          tenantId: new UUID(testTenantId),
          limit: 10,
          sortOrder: 'asc',
        },
        principal,
      );

      expect(result.data.length).toBe(3);
      // Verify ascending order
      for (let i = 1; i < result.data.length; i++) {
        expect(result.data[i].createdAt.getTime()).toBeGreaterThanOrEqual(
          result.data[i - 1].createdAt.getTime(),
        );
      }
    });

    it('should sort in descending order', async () => {
      const principal = createMockPrincipal();

      const result = await attachmentRepo.findMany(
        {
          tenantId: new UUID(testTenantId),
          limit: 10,
          sortOrder: 'desc',
        },
        principal,
      );

      expect(result.data.length).toBe(3);
      // Verify descending order
      for (let i = 1; i < result.data.length; i++) {
        expect(result.data[i].createdAt.getTime()).toBeLessThanOrEqual(
          result.data[i - 1].createdAt.getTime(),
        );
      }
    });

    it('should filter by date range', async () => {
      const principal = createMockPrincipal();
      const now = new Date();
      const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

      const result = await attachmentRepo.findMany(
        {
          tenantId: new UUID(testTenantId),
          fromDate: yesterday,
          toDate: tomorrow,
          limit: 10,
          sortOrder: 'desc',
        },
        principal,
      );

      expect(result.data.length).toBe(3);
      expect(result.data.every(a => a.createdAt >= yesterday && a.createdAt <= tomorrow)).toBe(
        true,
      );
    });

    it('should exclude deleted attachments by default', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest({ fileHash: 'to-delete' });
      const created = await attachmentRepo.create(request, principal);

      await attachmentRepo.softDelete(created.id, principal);

      const result = await attachmentRepo.findMany(
        {
          tenantId: new UUID(testTenantId),
          limit: 10,
          sortOrder: 'desc',
        },
        principal,
      );

      expect(result.data.length).toBe(3);
      expect(result.data.every(a => !a.deleted)).toBe(true);
    });

    it('should include deleted attachments when requested', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest({ fileHash: 'to-delete' });
      const created = await attachmentRepo.create(request, principal);

      await attachmentRepo.softDelete(created.id, principal);

      const result = await attachmentRepo.findMany(
        {
          tenantId: new UUID(testTenantId),
          includeDeleted: true,
          limit: 10,
          sortOrder: 'desc',
        },
        principal,
      );

      expect(result.data.length).toBe(4);
      expect(result.data.some(a => a.deleted)).toBe(true);
    });

    it('should filter by entityType and entityId', async () => {
      const principal = createMockPrincipal();
      const entityId = new UUID();

      // Create an attachment and link it to an entity
      const attachmentRequest = createMockAttachmentRequest({ fileHash: 'linked-attachment' });
      const attachment = await attachmentRepo.create(attachmentRequest, principal);

      // Create a link to the attachment
      await db
        .insertInto('attachment.attachment_links')
        .values({
          id: new UUID().attributes.value,
          tenantId: testTenantId,
          attachmentId: attachment.id.attributes.value,
          entityType: 'incident',
          entityId: entityId.attributes.value,
          metadata: null,
          deleted: false,
          createdBy: systemUserId,
          createdAt: new Date(),
          modifiedBy: systemUserId,
          modifiedAt: new Date(),
        })
        .execute();

      // Search by entityType and entityId
      const result = await attachmentRepo.findMany(
        {
          tenantId: new UUID(testTenantId),
          entityType: 'incident',
          entityId: entityId,
          limit: 10,
          sortOrder: 'desc',
        },
        principal,
      );

      expect(result.data.length).toBe(1);
      expect(result.data[0].id.attributes.value).toBe(attachment.id.attributes.value);
    });

    it('should filter by entityType and entityId with no results', async () => {
      const principal = createMockPrincipal();
      const nonExistentEntityId = new UUID();

      const result = await attachmentRepo.findMany(
        {
          tenantId: new UUID(testTenantId),
          entityType: 'incident',
          entityId: nonExistentEntityId,
          limit: 10,
          sortOrder: 'desc',
        },
        principal,
      );

      expect(result.data.length).toBe(0);
    });

    it('should use cursor with ascending sort order', async () => {
      const principal = createMockPrincipal();

      const firstPage = await attachmentRepo.findMany(
        {
          tenantId: new UUID(testTenantId),
          limit: 1,
          sortOrder: 'asc',
        },
        principal,
      );

      expect(firstPage.data.length).toBe(1);
      expect(firstPage.pagination.hasMore).toBe(true);
      expect(firstPage.pagination.nextCursor).toBeDefined();

      const secondPage = await attachmentRepo.findMany(
        {
          tenantId: new UUID(testTenantId),
          limit: 1,
          cursor: firstPage.pagination.nextCursor,
          sortOrder: 'asc',
        },
        principal,
      );

      expect(secondPage.data.length).toBe(1);
      expect(secondPage.data[0].createdAt.getTime()).toBeGreaterThanOrEqual(
        firstPage.data[0].createdAt.getTime(),
      );
    });

    it('should use cursor with descending sort order', async () => {
      const principal = createMockPrincipal();

      const firstPage = await attachmentRepo.findMany(
        {
          tenantId: new UUID(testTenantId),
          limit: 1,
          sortOrder: 'desc',
        },
        principal,
      );

      expect(firstPage.data.length).toBe(1);
      expect(firstPage.pagination.hasMore).toBe(true);
      expect(firstPage.pagination.nextCursor).toBeDefined();

      const secondPage = await attachmentRepo.findMany(
        {
          tenantId: new UUID(testTenantId),
          limit: 1,
          cursor: firstPage.pagination.nextCursor,
          sortOrder: 'desc',
        },
        principal,
      );

      expect(secondPage.data.length).toBe(1);
      expect(secondPage.data[0].createdAt.getTime()).toBeLessThanOrEqual(
        firstPage.data[0].createdAt.getTime(),
      );
    });

    it('should respect limit constraint', async () => {
      const principal = createMockPrincipal();

      const result = await attachmentRepo.findMany(
        {
          tenantId: new UUID(testTenantId),
          limit: 1000,
          sortOrder: 'desc',
        },
        principal,
      );

      expect(result.pagination.limit).toBe(1000);
    });

    it('should return empty result for tenant with no attachments', async () => {
      const principal = createMockPrincipal();
      const emptyTenantId = new UUID();

      const result = await attachmentRepo.findMany(
        {
          tenantId: emptyTenantId,
          limit: 10,
          sortOrder: 'desc',
        },
        principal,
      );

      expect(result.data.length).toBe(0);
      expect(result.pagination.hasMore).toBe(false);
    });
  });

  describe('edge cases', () => {
    it('should handle very long filenames', async () => {
      const principal = createMockPrincipal();
      const longFilename = 'a'.repeat(255) + '.pdf';
      const request = createMockAttachmentRequest({
        fileName: longFilename,
      });

      const attachment = await attachmentRepo.create(request, principal);

      expect(attachment.fileName).toBe(longFilename);
      expect(attachment.fileName.length).toBe(259);
    });

    it('should handle empty file buffers', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest({
        fileBuffer: Buffer.alloc(0),
      });

      const attachment = await attachmentRepo.create(request, principal);

      expect(attachment.fileSize).toBe(0);
    });

    it('should handle concurrent creates', async () => {
      const principal = createMockPrincipal();

      const creates = Array.from({ length: 5 }, async (_, i) =>
        attachmentRepo.create(
          createMockAttachmentRequest({
            fileName: `concurrent-${i}.pdf`,
            fileHash: `concurrent-hash-${i}`,
          }),
          principal,
        ),
      );

      const attachments = await Promise.all(creates);

      expect(attachments.length).toBe(5);
      const ids = attachments.map(a => a.id.attributes.value);
      const uniqueIds = new Set(ids);
      expect(uniqueIds.size).toBe(5);
    });
  });
});
