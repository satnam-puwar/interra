import { Attachment, type CreateAttachmentRequest } from '@domain/entities';
import type { AttachmentDatabase } from '@infrastructure/database/database';
import type { Principal } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { setupDatabaseSnapshot } from '@infrastructure/database/db-testcontainer';
import { PgAttachmentRepository } from './attachment.repo.pg';

describe('PgAttachmentRepository ', () => {
  let db: Kysely<AttachmentDatabase>;
  let attachmentRepo: PgAttachmentRepository;
  let pool: Pool;
  let snapshot: Awaited<ReturnType<typeof setupDatabaseSnapshot>>;
  let pgContainer: Awaited<ReturnType<typeof setupDatabaseSnapshot>>['pgContainer'];

  beforeAll(async () => {
    snapshot = await setupDatabaseSnapshot();
    ({ pgContainer } = snapshot);
    pool = new Pool({ ...snapshot.connectionConfig, max: 1 });
    db = new Kysely<AttachmentDatabase>({
      dialect: new PostgresDialect({ pool }),
      plugins: [new CamelCasePlugin()],
    });
    attachmentRepo = new PgAttachmentRepository(db);
  }, 60000);

  const systemUserId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
  const testTenantId = 'f47ac10b-58cc-4372-a567-0e02b2c3d480';

  afterAll(async () => {
    await db.destroy();
    await pgContainer.stop();
  });

  beforeEach(async () => {
    await pool.query('BEGIN');
  });

  afterEach(async () => {
    await pool.query('ROLLBACK');
  });

  function createMockPrincipal(): Principal {
    return {
      userId: new UUID(systemUserId),
      tenantId: new UUID(testTenantId),
      authenticated: true,
    } as Principal;
  }

  function createMockAttachmentRequest(overrides?: Partial<CreateAttachmentRequest>): CreateAttachmentRequest {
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
      const request = createMockAttachmentRequest();

      const attachment = await attachmentRepo.create(request);

      expect(attachment.id).toBeInstanceOf(UUID);
      expect(attachment.attributes.tenantId.attributes.value).toBe(testTenantId);
      expect(attachment.attributes.fileName).toBe('test-file.pdf');
      expect(attachment.attributes.fileDescription).toBe('Test file description');
      expect(attachment.attributes.fileSize).toBe(request.fileBuffer.length);
      expect(attachment.attributes.fileHash).toBe('abc123hash');
      expect(attachment.attributes.contentType).toBe('application/pdf');
      expect(attachment.attributes.storageUri).toBe('blob://container/test-file.pdf');
      expect(attachment.createdBy.attributes.value).toBe(systemUserId);
      expect(attachment.updatedBy.attributes.value).toBe(systemUserId);
      expect(attachment.attributes.version).toBe(1);
      expect(attachment.isDeleted).toBe(false);
      expect(attachment.createdAt).toBeInstanceOf(Date);
      expect(attachment.updatedAt).toBeInstanceOf(Date);
    });

    it('should create attachment with null description', async () => {
      const request = createMockAttachmentRequest({ fileDescription: null });

      const attachment = await attachmentRepo.create(request);

      expect(attachment.attributes.fileDescription).toBeNull();
      expect(attachment.attributes.fileName).toBe('test-file.pdf');
    });

    it('should throw error when storageUri is missing', async () => {
      const request = createMockAttachmentRequest();
      delete (request as Partial<typeof request>).storageUri;

      await expect(attachmentRepo.create(request as CreateAttachmentRequest)).rejects.toThrow(
        'storageUri and fileHash must be set by caller before creating attachment',
      );
    });

    it('should throw error when fileHash is missing', async () => {
      const request = createMockAttachmentRequest();
      delete (request as Partial<typeof request>).fileHash;

      await expect(attachmentRepo.create(request as CreateAttachmentRequest)).rejects.toThrow(
        'storageUri and fileHash must be set by caller before creating attachment',
      );
    });

    it('should handle different content types', async () => {
      const request = createMockAttachmentRequest({
        contentType: 'image/jpeg',
        fileName: 'photo.jpg',
      });

      const attachment = await attachmentRepo.create(request);

      expect(attachment.attributes.contentType).toBe('image/jpeg');
      expect(attachment.attributes.fileName).toBe('photo.jpg');
    });

    it('should handle large file sizes', async () => {
      const largeBuffer = Buffer.alloc(10 * 1024 * 1024); // 10MB
      const request = createMockAttachmentRequest({
        fileBuffer: largeBuffer,
      });

      const attachment = await attachmentRepo.create(request);

      expect(attachment.attributes.fileSize).toBe(10 * 1024 * 1024);
    });

    it('should handle special characters in filename', async () => {
      const request = createMockAttachmentRequest({
        fileName: 'test file (2023) - final [v2].pdf',
      });

      const attachment = await attachmentRepo.create(request);

      expect(attachment.attributes.fileName).toBe('test file (2023) - final [v2].pdf');
    });

    it('should handle unicode characters in description', async () => {
      const request = createMockAttachmentRequest({
        fileDescription: '测试文件 📎 Tëst Fílé',
      });

      const attachment = await attachmentRepo.create(request);

      expect(attachment.attributes.fileDescription).toBe('测试文件 📎 Tëst Fílé');
    });
  });

  describe('findById', () => {
    it('should find attachment by id', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request);

      const found = await attachmentRepo.findById(created.id, principal.tenantId);

      expect(found).not.toBeNull();
      expect(found?.id.attributes.value).toBe(created.id.attributes.value);
      expect(found?.attributes.fileName).toBe(created.attributes.fileName);
      expect(found?.attributes.fileHash).toBe(created.attributes.fileHash);
    });

    it('should return null for non-existent id', async () => {
      const principal = createMockPrincipal();
      const nonExistentId = new UUID();

      const found = await attachmentRepo.findById(nonExistentId, principal.tenantId);

      expect(found).toBeNull();
    });

    it('should not return deleted attachments', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request);

      await attachmentRepo.delete(created.id, principal, principal.tenantId);

      const found = await attachmentRepo.findById(created.id, principal.tenantId);

      expect(found).toBeNull();
    });

    it('should return correct instance types', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request);

      const found = await attachmentRepo.findById(created.id, principal.tenantId);

      expect(found?.id).toBeInstanceOf(UUID);
      expect(found?.attributes.tenantId).toBeInstanceOf(UUID);
      expect(found?.createdBy).toBeInstanceOf(UUID);
      expect(found?.updatedBy).toBeInstanceOf(UUID);
      expect(found?.createdAt).toBeInstanceOf(Date);
      expect(found?.updatedAt).toBeInstanceOf(Date);
    });
  });

  describe('findByIds', () => {
    it('should return empty array when given empty array', async () => {
      const principal = createMockPrincipal();

      const result = await attachmentRepo.findByIds([], principal.tenantId);

      expect(result).toEqual([]);
    });

    it('should find single attachment by id', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request);

      const result = await attachmentRepo.findByIds([created.id], principal.tenantId);

      expect(result.length).toBe(1);
      expect(result[0].id.attributes.value).toBe(created.id.attributes.value);
      expect(result[0].attributes.fileName).toBe(created.attributes.fileName);
    });

    it('should find multiple attachments by ids', async () => {
      const principal = createMockPrincipal();
      const request1 = createMockAttachmentRequest({ fileHash: 'hash1', fileName: 'file1.pdf' });
      const request2 = createMockAttachmentRequest({ fileHash: 'hash2', fileName: 'file2.pdf' });
      const request3 = createMockAttachmentRequest({ fileHash: 'hash3', fileName: 'file3.pdf' });

      const created1 = await attachmentRepo.create(request1);
      const created2 = await attachmentRepo.create(request2);
      const created3 = await attachmentRepo.create(request3);

      const result = await attachmentRepo.findByIds([created1.id, created2.id, created3.id], principal.tenantId);

      expect(result.length).toBe(3);
      const ids = result.map(a => a.id.attributes.value);
      expect(ids).toContain(created1.id.attributes.value);
      expect(ids).toContain(created2.id.attributes.value);
      expect(ids).toContain(created3.id.attributes.value);
    });

    it('should only return attachments that exist', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request);
      const nonExistentId = new UUID();

      const result = await attachmentRepo.findByIds([created.id, nonExistentId], principal.tenantId);

      expect(result.length).toBe(1);
      expect(result[0].id.attributes.value).toBe(created.id.attributes.value);
    });

    it('should not return deleted attachments', async () => {
      const principal = createMockPrincipal();
      const request1 = createMockAttachmentRequest({ fileHash: 'hash1' });
      const request2 = createMockAttachmentRequest({ fileHash: 'hash2' });

      const created1 = await attachmentRepo.create(request1);
      const created2 = await attachmentRepo.create(request2);

      await attachmentRepo.delete(created2.id, principal, principal.tenantId);

      const result = await attachmentRepo.findByIds([created1.id, created2.id], principal.tenantId);

      expect(result.length).toBe(1);
      expect(result[0].id.attributes.value).toBe(created1.id.attributes.value);
    });

    it('should filter by tenant id', async () => {
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request);
      const differentTenantId = new UUID();

      const result = await attachmentRepo.findByIds([created.id], differentTenantId);

      expect(result.length).toBe(0);
    });

    it('should handle duplicate ids in input', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request);

      const result = await attachmentRepo.findByIds([created.id, created.id, created.id], principal.tenantId);

      expect(result.length).toBe(1);
      expect(result[0].id.attributes.value).toBe(created.id.attributes.value);
    });

    it('should return correct instance types', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request);

      const result = await attachmentRepo.findByIds([created.id], principal.tenantId);

      expect(result[0].id).toBeInstanceOf(UUID);
      expect(result[0].attributes.tenantId).toBeInstanceOf(UUID);
      expect(result[0].createdBy).toBeInstanceOf(UUID);
      expect(result[0].updatedBy).toBeInstanceOf(UUID);
      expect(result[0].createdAt).toBeInstanceOf(Date);
      expect(result[0].updatedAt).toBeInstanceOf(Date);
    });
  });

  describe('findByHash', () => {
    it('should find attachment by hash and tenant', async () => {
      const request = createMockAttachmentRequest({ fileHash: 'unique-hash-123' });
      await attachmentRepo.create(request);

      const found = await attachmentRepo.findByHash('unique-hash-123', new UUID(testTenantId));

      expect(found).not.toBeNull();
      expect(found?.attributes.fileHash).toBe('unique-hash-123');
      expect(found?.attributes.tenantId.attributes.value).toBe(testTenantId);
    });

    it('should return null for non-existent hash', async () => {
      const found = await attachmentRepo.findByHash('non-existent-hash', new UUID(testTenantId));

      expect(found).toBeNull();
    });

    it('should not return attachments from different tenant', async () => {
      const request = createMockAttachmentRequest({ fileHash: 'tenant-specific-hash' });
      await attachmentRepo.create(request);

      const differentTenantId = new UUID();
      const found = await attachmentRepo.findByHash('tenant-specific-hash', differentTenantId);

      expect(found).toBeNull();
    });

    it('should not return deleted attachments by hash', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest({ fileHash: 'deleted-hash' });
      const created = await attachmentRepo.create(request);

      await attachmentRepo.delete(created.id, principal, principal.tenantId);

      const found = await attachmentRepo.findByHash('deleted-hash', new UUID(testTenantId));

      expect(found).toBeNull();
    });
  });

  describe('update', () => {
    it('should update attachment description', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request);

      const updated = created;
      updated.attributes.fileDescription = 'Updated description';

      const result = await attachmentRepo.update(created.id, updated, principal, principal.tenantId);

      expect(result.attributes.fileDescription).toBe('Updated description');
      expect(result.attributes.version).toBe(2);
      expect(result.updatedBy.attributes.value).toBe(systemUserId);
      expect(result.id.attributes.value).toBe(created.id.attributes.value);
    });

    it('should update deleted flag', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request);

      const updated = await attachmentRepo.update(created.id, { isDeleted: true }, principal, principal.tenantId);

      expect(updated.isDeleted).toBe(true);
      expect(updated.attributes.version).toBe(2);
    });

    it('should increment version on update', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request);

      expect(created.attributes.version).toBe(1);

      const updated1 = created;
      updated1.updateFileDescription('First update');
      const results1 = await attachmentRepo.update(updated1.id, updated1, principal, principal.tenantId);
      expect(results1.attributes.version).toBe(2);

      const updated2 = updated1;
      updated2.updateFileDescription('Second update');
      const results2 = await attachmentRepo.update(updated2.id, updated2, principal, principal.tenantId);
      expect(results2.attributes.version).toBe(3);
    });

    it('should preserve immutable fields on update', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request);

      const updated = created;
      updated.updateFileDescription('New description');

      const result = await attachmentRepo.update(created.id, updated, principal, principal.tenantId);

      expect(result.attributes.fileName).toBe(created.attributes.fileName);
      expect(result.attributes.fileHash).toBe(created.attributes.fileHash);
      expect(result.attributes.storageUri).toBe(created.attributes.storageUri);
      expect(result.attributes.fileSize).toBe(created.attributes.fileSize);
      expect(result.attributes.contentType).toBe(created.attributes.contentType);
      expect(result.createdAt.getTime()).toBe(created.createdAt.getTime());
      expect(result.createdBy.attributes.value).toBe(created.createdBy.attributes.value);
    });

    it('should update updatedAt timestamp', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request);

      await new Promise(resolve => setTimeout(resolve, 10));

      const updated = created;
      updated.updateFileDescription('Updated');

      const result = await attachmentRepo.update(created.id, updated, principal, principal.tenantId);
      expect(result.updatedAt.getTime()).toBeGreaterThanOrEqual(created.updatedAt.getTime());
    });

    it('should throw error when updating non-existent attachment', async () => {
      const principal = createMockPrincipal();
      const nonExistentId = new UUID();

      const attachment = Attachment.create(
        {
          tenantId: new UUID(testTenantId),
          storageUri: 'test-uri',
          fileName: 'test-file',
          fileDescription: 'test-description',
          fileSize: 12345,
          fileHash: 'test-hash',
          contentType: 'application/pdf',
        },
        {
          createdBy: principal.userId,
          updatedBy: principal.userId,
        },
      );

      await expect(attachmentRepo.update(nonExistentId, attachment, principal, principal.tenantId)).rejects.toThrow();
    });
  });

  describe('delete', () => {
    it('should soft delete an attachment', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request);

      await attachmentRepo.delete(created.id, principal, principal.tenantId);

      const found = await attachmentRepo.findById(created.id, principal.tenantId);
      expect(found).toBeNull();
    });

    it('should increment version on soft delete', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request);

      await attachmentRepo.delete(created.id, principal, principal.tenantId);

      // Query directly from database to verify deleted flag and version
      const result = await db
        .selectFrom('attachment.attachments')
        .selectAll()
        .where('id', '=', created.id.attributes.value)
        .executeTakeFirst();

      expect(result?.isDeleted).toBe(true);
      expect(result?.version).toBe(2);
    });

    it('should update updatedBy on soft delete', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest();
      const created = await attachmentRepo.create(request);

      await attachmentRepo.delete(created.id, principal, principal.tenantId);

      const result = await db
        .selectFrom('attachment.attachments')
        .selectAll()
        .where('id', '=', created.id.attributes.value)
        .executeTakeFirst();

      expect(result?.updatedBy).toBe(systemUserId);
    });
  });

  describe('findMany', () => {
    beforeEach(async () => {
      // Create multiple test attachments
      await attachmentRepo.create(
        createMockAttachmentRequest({
          fileName: 'doc1.pdf',
          contentType: 'application/pdf',
          fileHash: 'hash1',
          tenantId: new UUID(testTenantId),
        }),
      );

      await attachmentRepo.create(
        createMockAttachmentRequest({
          fileName: 'image1.jpg',
          contentType: 'image/jpeg',
          fileHash: 'hash2',
          tenantId: new UUID(testTenantId),
        }),
      );

      await attachmentRepo.create(
        createMockAttachmentRequest({
          fileName: 'doc2.pdf',
          contentType: 'application/pdf',
          fileHash: 'hash3',
          tenantId: new UUID(testTenantId),
        }),
      );

      // Ensure deterministic, distinct timestamps for cursor-based pagination
      const base = Date.now();
      await db
        .updateTable('attachment.attachments')
        .set({ createdAt: new Date(base) })
        .where('fileHash', '=', 'hash1')
        .execute();
      await db
        .updateTable('attachment.attachments')
        .set({ createdAt: new Date(base + 10) })
        .where('fileHash', '=', 'hash2')
        .execute();
      await db
        .updateTable('attachment.attachments')
        .set({ createdAt: new Date(base + 20) })
        .where('fileHash', '=', 'hash3')
        .execute();
    });

    it('should find all attachments for tenant', async () => {
      const result = await attachmentRepo.findMany({
        tenantId: new UUID(testTenantId),
        limit: 10,
        sortOrder: 'desc',
      });

      expect(result.data.length).toBe(3);
      expect(result.pagination.hasMore).toBe(false);
    });

    it('should filter by content type', async () => {
      const result = await attachmentRepo.findMany({
        tenantId: new UUID(testTenantId),
        contentType: 'application/pdf',
        limit: 10,
        sortOrder: 'desc',
      });

      expect(result.data.length).toBe(2);
      expect(result.data.every(a => a.attributes.contentType === 'application/pdf')).toBe(true);
    });

    it('should paginate results', async () => {
      const firstPage = await attachmentRepo.findMany({
        tenantId: new UUID(testTenantId),
        limit: 2,
        sortOrder: 'desc',
      });

      expect(firstPage.data.length).toBe(2);
      expect(firstPage.pagination.hasMore).toBe(true);
      expect(firstPage.pagination.nextCursor).toBeDefined();

      const secondPage = await attachmentRepo.findMany({
        tenantId: new UUID(testTenantId),
        limit: 2,
        cursor: firstPage.pagination.nextCursor,
        sortOrder: 'desc',
      });

      expect(secondPage.data.length).toBe(1);
      expect(secondPage.pagination.hasMore).toBe(false);
    });

    it('should sort in ascending order', async () => {
      const result = await attachmentRepo.findMany({
        tenantId: new UUID(testTenantId),
        limit: 10,
        sortOrder: 'asc',
      });

      expect(result.data.length).toBe(3);
      // Verify ascending order
      for (let i = 1; i < result.data.length; i++) {
        expect(result.data[i].createdAt.getTime()).toBeGreaterThanOrEqual(result.data[i - 1].createdAt.getTime());
      }
    });

    it('should sort in descending order', async () => {
      const result = await attachmentRepo.findMany({
        tenantId: new UUID(testTenantId),
        limit: 10,
        sortOrder: 'desc',
      });

      expect(result.data.length).toBe(3);
      // Verify descending order
      for (let i = 1; i < result.data.length; i++) {
        expect(result.data[i].createdAt.getTime()).toBeLessThanOrEqual(result.data[i - 1].createdAt.getTime());
      }
    });

    it('should filter by date range', async () => {
      const now = new Date();
      const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

      const result = await attachmentRepo.findMany({
        tenantId: new UUID(testTenantId),
        fromDate: yesterday,
        toDate: tomorrow,
        limit: 10,
        sortOrder: 'desc',
      });

      expect(result.data.length).toBe(3);
      expect(result.data.every(a => a.createdAt >= yesterday && a.createdAt <= tomorrow)).toBe(true);
    });

    it('should exclude deleted attachments by default', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest({ fileHash: 'to-delete' });
      const created = await attachmentRepo.create(request);

      await attachmentRepo.delete(created.id, principal, principal.tenantId);

      const result = await attachmentRepo.findMany({
        tenantId: new UUID(testTenantId),
        limit: 10,
        sortOrder: 'desc',
      });

      expect(result.data.length).toBe(3);
      expect(result.data.every(a => !a.isDeleted)).toBe(true);
    });

    it('should include deleted attachments when requested', async () => {
      const principal = createMockPrincipal();
      const request = createMockAttachmentRequest({ fileHash: 'to-delete' });
      const created = await attachmentRepo.create(request);

      await attachmentRepo.delete(created.id, principal, principal.tenantId);

      const result = await attachmentRepo.findMany({
        tenantId: new UUID(testTenantId),
        includeDeleted: true,
        limit: 10,
        sortOrder: 'desc',
      });

      expect(result.data.length).toBe(4);
      expect(result.data.some(a => a.isDeleted)).toBe(true);
    });

    it('should filter by entityType and entityId', async () => {
      const entityId = new UUID();

      // Create an attachment and link it to an entity
      const attachmentRequest = createMockAttachmentRequest({ fileHash: 'linked-attachment' });
      const attachment = await attachmentRepo.create(attachmentRequest);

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
          isDeleted: false,
          createdBy: systemUserId,
          createdAt: new Date(),
          updatedBy: systemUserId,
          updatedAt: new Date(),
        })
        .execute();

      // Search by entityType and entityId
      const result = await attachmentRepo.findMany({
        tenantId: new UUID(testTenantId),
        entityType: 'incident',
        entityId: entityId,
        limit: 10,
        sortOrder: 'desc',
      });

      expect(result.data.length).toBe(1);
      expect(result.data[0].id.attributes.value).toBe(attachment.id.attributes.value);
    });

    it('should filter by entityType and entityId with no results', async () => {
      const nonExistentEntityId = new UUID();

      const result = await attachmentRepo.findMany({
        tenantId: new UUID(testTenantId),
        entityType: 'incident',
        entityId: nonExistentEntityId,
        limit: 10,
        sortOrder: 'desc',
      });

      expect(result.data.length).toBe(0);
    });

    it('should use cursor with ascending sort order', async () => {
      const firstPage = await attachmentRepo.findMany({
        tenantId: new UUID(testTenantId),
        limit: 1,
        sortOrder: 'asc',
      });

      expect(firstPage.data.length).toBe(1);
      expect(firstPage.pagination.hasMore).toBe(true);
      expect(firstPage.pagination.nextCursor).toBeDefined();

      const secondPage = await attachmentRepo.findMany({
        tenantId: new UUID(testTenantId),
        limit: 1,
        cursor: firstPage.pagination.nextCursor,
        sortOrder: 'asc',
      });

      expect(secondPage.data.length).toBe(1);
      expect(secondPage.data[0].createdAt.getTime()).toBeGreaterThanOrEqual(firstPage.data[0].createdAt.getTime());
    });

    it('should use cursor with descending sort order', async () => {
      const firstPage = await attachmentRepo.findMany({
        tenantId: new UUID(testTenantId),
        limit: 1,
        sortOrder: 'desc',
      });

      expect(firstPage.data.length).toBe(1);
      expect(firstPage.pagination.hasMore).toBe(true);
      expect(firstPage.pagination.nextCursor).toBeDefined();

      const secondPage = await attachmentRepo.findMany({
        tenantId: new UUID(testTenantId),
        limit: 1,
        cursor: firstPage.pagination.nextCursor,
        sortOrder: 'desc',
      });

      expect(secondPage.data.length).toBe(1);
      expect(secondPage.data[0].createdAt.getTime()).toBeLessThanOrEqual(firstPage.data[0].createdAt.getTime());
    });

    it('should respect limit constraint', async () => {
      const result = await attachmentRepo.findMany({
        tenantId: new UUID(testTenantId),
        limit: 1000,
        sortOrder: 'desc',
      });

      expect(result.pagination.limit).toBe(1000);
    });

    it('should return empty result for tenant with no attachments', async () => {
      const emptyTenantId = new UUID();

      const result = await attachmentRepo.findMany({
        tenantId: emptyTenantId,
        limit: 10,
        sortOrder: 'desc',
      });

      expect(result.data.length).toBe(0);
      expect(result.pagination.hasMore).toBe(false);
    });
  });

  describe('edge cases', () => {
    it('should handle very long filenames', async () => {
      const longFilename = 'a'.repeat(255) + '.pdf';
      const request = createMockAttachmentRequest({
        fileName: longFilename,
      });

      const attachment = await attachmentRepo.create(request);

      expect(attachment.attributes.fileName).toBe(longFilename);
      expect(attachment.attributes.fileName.length).toBe(259);
    });

    it('should handle empty file buffers', async () => {
      const request = createMockAttachmentRequest({
        fileBuffer: Buffer.alloc(0),
      });

      const attachment = await attachmentRepo.create(request);

      expect(attachment.attributes.fileSize).toBe(0);
    });

    it('should handle concurrent creates', async () => {
      const creates = Array.from({ length: 5 }, async (_, i) =>
        attachmentRepo.create(
          createMockAttachmentRequest({
            fileName: `concurrent-${i}.pdf`,
            fileHash: `concurrent-hash-${i}`,
          }),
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
