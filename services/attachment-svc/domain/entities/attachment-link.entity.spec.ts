import { UUID } from '@intterra/shared-domain/value-objects';
import { createMockAttachmentLink } from '@src/tests/fixtures';
import { describe, expect, it } from 'vitest';
import { AttachmentLink, type CreateAttachmentLinkRequest } from './attachment-link.entity';
import { BadValueError } from '@intterra/errors';

describe('AttachmentLink Entity', () => {
  const tenantId = new UUID();
  const userId = new UUID();
  const attachmentId = new UUID();
  const linkId = new UUID();
  const entityId = new UUID();

  describe('AttachmentLink structure', () => {
    it('should have all required properties', () => {
      const link = createMockAttachmentLink(
        {
          tenantId,
          attachmentId,
          entityType: 'IncidentReport',
          entityId,
          metadata: { priority: 'high', category: 'evidence' },
          version: 1,
        },
        {
          id: linkId,
          createdAt: new Date('2024-01-01T00:00:00.000Z'),
          createdBy: userId,
          updatedAt: new Date('2024-01-01T00:00:00.000Z'),
          updatedBy: userId,
          isDeleted: false,
        },
      );

      expect(link).toBeTypeOf('object');
      expect(link.id).toBeInstanceOf(UUID);
      expect(link.attributes.tenantId).toBeInstanceOf(UUID);
      expect(link.attributes.attachmentId).toBeInstanceOf(UUID);
      expect(link.attributes.entityType).toBe('IncidentReport');
      expect(link.attributes.entityId).toBeInstanceOf(UUID);
      expect(link.attributes.metadata).toEqual({ priority: 'high', category: 'evidence' });
      expect(link.attributes.version).toBe(1);
      expect(link.createdAt).toBeInstanceOf(Date);
      expect(link.createdBy).toBeInstanceOf(UUID);
      expect(link.updatedAt).toBeInstanceOf(Date);
      expect(link.updatedBy).toBeInstanceOf(UUID);
      expect(link.isDeleted).toBe(false);
    });

    it('should allow undefined metadata', () => {
      const link = createMockAttachmentLink(
        {
          tenantId,
          attachmentId,
          entityType: 'MediaReport',
          metadata: null,
          entityId,
          version: 1,
        },
        {
          id: linkId,
          createdAt: new Date('2024-01-01T00:00:00.000Z'),
          createdBy: userId,
          updatedAt: new Date('2024-01-01T00:00:00.000Z'),
          updatedBy: userId,
          isDeleted: false,
        },
      );

      expect(link.attributes.metadata).toBeNull();
    });

    it('should throw BadValueError for empty entityType', () => {
      expect(() =>
        AttachmentLink.create(
          {
            tenantId,
            attachmentId,
            entityType: '',
            entityId,
            metadata: null,
            version: 1,
          },
          {
            id: linkId,
            createdAt: new Date('2024-01-01T00:00:00.000Z'),
            createdBy: userId,
            updatedAt: new Date('2024-01-01T00:00:00.000Z'),
            updatedBy: userId,
            isDeleted: false,
          },
        ),
      ).toThrowError(new BadValueError('Entity type cannot be empty'));
    });

    it('should support various entity types', () => {
      const entityTypes = ['IncidentReport', 'MediaReport', 'Document', 'User'];

      entityTypes.forEach(entityType => {
        const link = createMockAttachmentLink(
          {
            tenantId,
            attachmentId,
            entityType,
            entityId,
            metadata: null,
            version: 1,
          },
          {
            id: linkId,
            createdAt: new Date('2024-01-01T00:00:00.000Z'),
            createdBy: userId,
            updatedAt: new Date('2024-01-01T00:00:00.000Z'),
            updatedBy: userId,
            isDeleted: false,
          },
        );

        expect(link.attributes.entityType).toBe(entityType);
      });
    });

    it('should support soft delete', () => {
      const link = createMockAttachmentLink(
        {
          tenantId,
          attachmentId,
          entityType: 'IncidentReport',
          entityId,
          metadata: null,
          version: 1,
        },
        {
          id: linkId,
          createdAt: new Date('2024-01-01T00:00:00.000Z'),
          createdBy: userId,
          updatedAt: new Date('2024-01-01T00:00:00.000Z'),
          updatedBy: userId,
          isDeleted: true,
        },
      );

      expect(link.isDeleted).toBe(true);
    });

    it('should support complex metadata', () => {
      const complexMetadata = {
        tags: ['urgent', 'confidential'],
        reviewedBy: 'user@example.com',
        reviewDate: '2024-01-15',
        notes: 'Important evidence document',
        relatedItems: [{ type: 'witness', id: '123' }],
      };

      const link = createMockAttachmentLink(
        {
          tenantId,
          attachmentId,
          entityType: 'IncidentReport',
          entityId,
          metadata: complexMetadata,
          version: 1,
        },
        {
          id: linkId,
          createdAt: new Date('2024-01-01T00:00:00.000Z'),
          createdBy: userId,
          updatedAt: new Date('2024-01-01T00:00:00.000Z'),
          updatedBy: userId,
          isDeleted: false,
        },
      );

      expect(link.attributes.metadata).toEqual(complexMetadata);
      expect(link.attributes.metadata?.tags).toContain('urgent');
      expect(link.attributes.metadata?.relatedItems).toHaveLength(1);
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

      const link1 = createMockAttachmentLink(
        {
          tenantId,
          attachmentId: sharedAttachmentId,
          entityType: 'IncidentReport',
          entityId: new UUID(),
          metadata: null,
          version: 1,
        },
        {
          id: new UUID(),
          createdAt: new Date('2024-01-01T00:00:00.000Z'),
          createdBy: userId,
          updatedAt: new Date('2024-01-01T00:00:00.000Z'),
          updatedBy: userId,
          isDeleted: false,
        },
      );

      const link2 = createMockAttachmentLink(
        {
          tenantId,
          attachmentId: sharedAttachmentId,
          entityType: 'MediaReport',
          entityId: new UUID(),
          metadata: null,
          version: 1,
        },
        {
          id: linkId,
          createdAt: new Date('2024-01-01T00:00:00.000Z'),
          createdBy: userId,
          updatedAt: new Date('2024-01-01T00:00:00.000Z'),
          updatedBy: userId,
          isDeleted: false,
        },
      );

      expect(link1.attributes.attachmentId).toEqual(link2.attributes.attachmentId);
      expect(link1.attributes.entityType).not.toBe(link2.attributes.entityType);
      expect(link1.id).not.toEqual(link2.id);
    });

    it('should link multiple attachments to one entity', () => {
      const sharedEntityId = new UUID();
      const sharedEntityType = 'IncidentReport';

      const link1 = createMockAttachmentLink(
        {
          tenantId,
          attachmentId: new UUID(),
          entityType: sharedEntityType,
          entityId: sharedEntityId,
          metadata: null,
          version: 1,
        },
        {
          id: new UUID(),
          createdAt: new Date('2024-01-01T00:00:00.000Z'),
          createdBy: userId,
          updatedAt: new Date('2024-01-01T00:00:00.000Z'),
          updatedBy: userId,
          isDeleted: false,
        },
      );

      const link2 = createMockAttachmentLink(
        {
          tenantId,
          attachmentId: new UUID(),
          entityType: sharedEntityType,
          entityId: sharedEntityId,
          metadata: null,
          version: 1,
        },
        {
          id: linkId,
          createdAt: new Date('2024-01-01T00:00:00.000Z'),
          createdBy: userId,
          updatedAt: new Date('2024-01-01T00:00:00.000Z'),
          updatedBy: userId,
          isDeleted: false,
        },
      );

      expect(link1.attributes.entityId).toEqual(link2.attributes.entityId);
      expect(link1.attributes.entityType).toBe(link2.attributes.entityType);
      expect(link1.attributes.attachmentId).not.toEqual(link2.attributes.attachmentId);
      expect(link1.id).not.toEqual(link2.id);
    });
  });
});
