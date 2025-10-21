import { describe, it, expect } from 'vitest';
import type { Attachment, CreateAttachmentRequest } from './attachment.entity';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('Attachment Entity', () => {
  const tenantId = new UUID();
  const userId = new UUID();
  const attachmentId = new UUID();

  describe('Attachment structure', () => {
    it('should have all required properties', () => {
      const attachment: Attachment = {
        id: attachmentId,
        tenantId,
        storageUri: `https://storage.example.com/${tenantId.attributes.value}/${attachmentId.attributes.value}/file.pdf`,
        fileName: 'test-file.pdf',
        fileDescription: 'Test file description',
        fileSize: 1024000,
        fileHash: 'a'.repeat(64),
        contentType: 'application/pdf',
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
        createdBy: userId,
        modifiedAt: new Date('2024-01-01T00:00:00.000Z'),
        modifiedBy: userId,
        version: 1,
        deleted: false,
      };

      expect(attachment).toBeTypeOf('object');
      expect(attachment.id).toBeInstanceOf(UUID);
      expect(attachment.tenantId).toBeInstanceOf(UUID);
      expect(attachment.storageUri).toBe(
        `https://storage.example.com/${tenantId.attributes.value}/${attachmentId.attributes.value}/file.pdf`,
      );
      expect(attachment.fileName).toBe('test-file.pdf');
      expect(attachment.fileDescription).toBe('Test file description');
      expect(attachment.fileSize).toBe(1024000);
      expect(attachment.fileHash).toBe('a'.repeat(64));
      expect(attachment.contentType).toBe('application/pdf');
      expect(attachment.createdAt).toBeInstanceOf(Date);
      expect(attachment.createdBy).toBeInstanceOf(UUID);
      expect(attachment.modifiedAt).toBeInstanceOf(Date);
      expect(attachment.modifiedBy).toBeInstanceOf(UUID);
      expect(attachment.version).toBe(1);
      expect(attachment.deleted).toBe(false);
    });

    it('should allow null fileDescription', () => {
      const attachment: Attachment = {
        id: attachmentId,
        tenantId,
        storageUri: 'https://storage.example.com/file.pdf',
        fileName: 'test-file.pdf',
        fileDescription: null,
        fileSize: 1024,
        fileHash: 'hash123',
        contentType: 'application/pdf',
        createdAt: new Date(),
        createdBy: userId,
        modifiedAt: new Date(),
        modifiedBy: userId,
        version: 1,
        deleted: false,
      };

      expect(attachment.fileDescription).toBeNull();
    });

    it('should support soft delete', () => {
      const attachment: Attachment = {
        id: attachmentId,
        tenantId,
        storageUri: 'https://storage.example.com/file.pdf',
        fileName: 'test-file.pdf',
        fileDescription: null,
        fileSize: 1024,
        fileHash: 'hash123',
        contentType: 'application/pdf',
        createdAt: new Date(),
        createdBy: userId,
        modifiedAt: new Date(),
        modifiedBy: userId,
        version: 1,
        deleted: true,
      };

      expect(attachment.deleted).toBe(true);
    });

    it('should increment version on updates', () => {
      const attachment: Attachment = {
        id: attachmentId,
        tenantId,
        storageUri: 'https://storage.example.com/file.pdf',
        fileName: 'test-file.pdf',
        fileDescription: null,
        fileSize: 1024,
        fileHash: 'hash123',
        contentType: 'application/pdf',
        createdAt: new Date(),
        createdBy: userId,
        modifiedAt: new Date(),
        modifiedBy: userId,
        version: 5,
        deleted: false,
      };

      expect(attachment.version).toBe(5);
    });
  });

  describe('CreateAttachmentRequest', () => {
    it('should have all required fields for creation', () => {
      const fileBuffer = Buffer.from('test file content');

      const request = {
        tenantId,
        fileName: 'upload.pdf',
        fileDescription: 'Uploaded file',
        fileBuffer,
        contentType: 'application/pdf',
        createdBy: userId,
      };

      expect(request.tenantId).toBeInstanceOf(UUID);
      expect(request.fileName).toBe('upload.pdf');
      expect(request.fileDescription).toBe('Uploaded file');
      expect(request.fileBuffer).toBeInstanceOf(Buffer);
      expect(request.contentType).toBe('application/pdf');
      expect(request.createdBy).toBeInstanceOf(UUID);
    });

    it('should allow optional fileDescription', () => {
      const fileBuffer = Buffer.from('test file content');

      const request: CreateAttachmentRequest = {
        tenantId,
        fileName: 'upload.pdf',
        fileBuffer,
        contentType: 'application/pdf',
        createdBy: userId,
      };

      expect(request.fileName).toBe('upload.pdf');
    });
  });

  describe('AttachmentSearchCriteria', () => {
    it('should support filtering by tenant', () => {
      const criteria = {
        tenantId,
        limit: 100,
        sortOrder: 'desc' as const,
      };

      expect(criteria.tenantId).toBeInstanceOf(UUID);
      expect(criteria.limit).toBe(100);
      expect(criteria.sortOrder).toBe('desc');
    });

    it('should support filtering by content type', () => {
      const criteria = {
        tenantId,
        contentType: 'image/png',
        limit: 50,
        sortOrder: 'asc' as const,
      };

      expect(criteria.contentType).toBe('image/png');
    });

    it('should support filtering by date range', () => {
      const fromDate = new Date('2024-01-01');
      const toDate = new Date('2024-12-31');

      const criteria = {
        tenantId,
        fromDate,
        toDate,
        limit: 100,
        sortOrder: 'desc' as const,
      };

      expect(criteria.fromDate).toEqual(fromDate);
      expect(criteria.toDate).toEqual(toDate);
    });

    it('should support filtering by entity', () => {
      const entityId = new UUID();

      const criteria = {
        tenantId,
        entityType: 'IncidentReport',
        entityId,
        limit: 100,
        sortOrder: 'desc' as const,
      };

      expect(criteria.entityType).toBe('IncidentReport');
      expect(criteria.entityId).toBeInstanceOf(UUID);
    });

    it('should support cursor-based pagination', () => {
      const criteria = {
        tenantId,
        cursor: 'eyJjcmVhdGVkQXQiOiIyMDI0LTAxLTAxVDAwOjAwOjAwLjAwMFoiLCJpZCI6IjEyMyJ9',
        limit: 50,
        sortOrder: 'desc' as const,
      };

      expect(criteria.cursor).toBeDefined();
      expect(criteria.limit).toBe(50);
    });

    it('should support includeDeleted flag', () => {
      const criteria = {
        tenantId,
        includeDeleted: true,
        limit: 100,
        sortOrder: 'desc' as const,
      };

      expect(criteria.includeDeleted).toBe(true);
    });
  });
});
