import { describe, it, expect } from 'vitest';
import type { AttachmentLink, CreateAttachmentLinkRequest } from './attachment-link.entity';
import { UUID } from '@intterra/shared-domain/value-objects';

describe('AttachmentLink Entity', () => {
  const tenantId = new UUID();
  const userId = new UUID();
  const attachmentId = new UUID();
  const linkId = new UUID();
  const entityId = new UUID();

  describe('AttachmentLink structure', () => {
    it('should have all required properties', () => {
      const link: AttachmentLink = {
        id: linkId,
        tenantId,
        attachmentId,
        entityType: 'IncidentReport',
        entityId,
        metadata: { priority: 'high', category: 'evidence' },
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
        createdBy: userId,
        modifiedAt: new Date('2024-01-01T00:00:00.000Z'),
        modifiedBy: userId,
        version: 1,
        deleted: false,
      };

      expect(link).toBeTypeOf('object');
      expect(link.id).toBeInstanceOf(UUID);
      expect(link.tenantId).toBeInstanceOf(UUID);
      expect(link.attachmentId).toBeInstanceOf(UUID);
      expect(link.entityType).toBe('IncidentReport');
      expect(link.entityId).toBeInstanceOf(UUID);
      expect(link.metadata).toEqual({ priority: 'high', category: 'evidence' });
      expect(link.createdAt).toBeInstanceOf(Date);
      expect(link.createdBy).toBeInstanceOf(UUID);
      expect(link.modifiedAt).toBeInstanceOf(Date);
      expect(link.modifiedBy).toBeInstanceOf(UUID);
      expect(link.version).toBe(1);
      expect(link.deleted).toBe(false);
    });

    it('should allow undefined metadata', () => {
      const link: AttachmentLink = {
        id: linkId,
        tenantId,
        attachmentId,
        entityType: 'MediaReport',
        entityId,
        metadata: null,
        createdAt: new Date(),
        createdBy: userId,
        modifiedAt: new Date(),
        modifiedBy: userId,
        version: 1,
        deleted: false,
      };

      expect(link.metadata).toBeNull();
    });

    it('should support various entity types', () => {
      const entityTypes = ['IncidentReport', 'MediaReport', 'Document', 'User'];

      entityTypes.forEach(entityType => {
        const link: AttachmentLink = {
          id: linkId,
          tenantId,
          attachmentId,
          entityType,
          entityId,
          metadata: null,
          createdAt: new Date(),
          createdBy: userId,
          modifiedAt: new Date(),
          modifiedBy: userId,
          version: 1,
          deleted: false,
        };

        expect(link.entityType).toBe(entityType);
      });
    });

    it('should support soft delete', () => {
      const link: AttachmentLink = {
        id: linkId,
        tenantId,
        attachmentId,
        entityType: 'IncidentReport',
        entityId,
        metadata: null,
        createdAt: new Date(),
        createdBy: userId,
        modifiedAt: new Date(),
        modifiedBy: userId,
        version: 1,
        deleted: true,
      };

      expect(link.deleted).toBe(true);
    });

    it('should support complex metadata', () => {
      const complexMetadata = {
        tags: ['urgent', 'confidential'],
        reviewedBy: 'user@example.com',
        reviewDate: '2024-01-15',
        notes: 'Important evidence document',
        relatedItems: [{ type: 'witness', id: '123' }],
      };

      const link: AttachmentLink = {
        id: linkId,
        tenantId,
        attachmentId,
        entityType: 'IncidentReport',
        entityId,
        metadata: complexMetadata,
        createdAt: new Date(),
        createdBy: userId,
        modifiedAt: new Date(),
        modifiedBy: userId,
        version: 1,
        deleted: false,
      };

      expect(link.metadata).toEqual(complexMetadata);
      expect(link.metadata?.tags).toContain('urgent');
      expect(link.metadata?.relatedItems).toHaveLength(1);
    });
  });

  describe('CreateAttachmentLinkRequest', () => {
    it('should have all required fields for creation', () => {
      const request = {
        tenantId,
        attachmentId,
        entityType: 'IncidentReport',
        entityId,
        metadata: { category: 'photo' },
        createdBy: userId,
      };

      expect(request.tenantId).toBeInstanceOf(UUID);
      expect(request.attachmentId).toBeInstanceOf(UUID);
      expect(request.entityType).toBe('IncidentReport');
      expect(request.entityId).toBeInstanceOf(UUID);
      expect(request.metadata).toEqual({ category: 'photo' });
      expect(request.createdBy).toBeInstanceOf(UUID);
    });

    it('should allow optional metadata', () => {
      const request: CreateAttachmentLinkRequest = {
        tenantId,
        attachmentId,
        entityType: 'Document',
        entityId,
        createdBy: userId,
      };

      expect(request.entityType).toBe('Document');
    });
  });

  describe('Link relationships', () => {
    it('should link one attachment to multiple entities', () => {
      const sharedAttachmentId = new UUID();

      const link1: AttachmentLink = {
        id: new UUID(),
        tenantId,
        attachmentId: sharedAttachmentId,
        entityType: 'IncidentReport',
        entityId: new UUID(),
        metadata: null,
        createdAt: new Date(),
        createdBy: userId,
        modifiedAt: new Date(),
        modifiedBy: userId,
        version: 1,
        deleted: false,
      };

      const link2: AttachmentLink = {
        id: new UUID(),
        tenantId,
        attachmentId: sharedAttachmentId,
        entityType: 'MediaReport',
        entityId: new UUID(),
        metadata: null,
        createdAt: new Date(),
        createdBy: userId,
        modifiedAt: new Date(),
        modifiedBy: userId,
        version: 1,
        deleted: false,
      };

      expect(link1.attachmentId).toEqual(link2.attachmentId);
      expect(link1.entityType).not.toBe(link2.entityType);
      expect(link1.id).not.toEqual(link2.id);
    });

    it('should link multiple attachments to one entity', () => {
      const sharedEntityId = new UUID();
      const sharedEntityType = 'IncidentReport';

      const link1: AttachmentLink = {
        id: new UUID(),
        tenantId,
        attachmentId: new UUID(),
        entityType: sharedEntityType,
        entityId: sharedEntityId,
        metadata: null,
        createdAt: new Date(),
        createdBy: userId,
        modifiedAt: new Date(),
        modifiedBy: userId,
        version: 1,
        deleted: false,
      };

      const link2: AttachmentLink = {
        id: new UUID(),
        tenantId,
        attachmentId: new UUID(),
        entityType: sharedEntityType,
        entityId: sharedEntityId,
        metadata: null,
        createdAt: new Date(),
        createdBy: userId,
        modifiedAt: new Date(),
        modifiedBy: userId,
        version: 1,
        deleted: false,
      };

      expect(link1.entityId).toEqual(link2.entityId);
      expect(link1.entityType).toBe(link2.entityType);
      expect(link1.attachmentId).not.toEqual(link2.attachmentId);
      expect(link1.id).not.toEqual(link2.id);
    });
  });
});
