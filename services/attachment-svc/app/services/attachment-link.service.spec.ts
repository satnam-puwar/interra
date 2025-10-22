import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { AttachmentLinkService } from './attachment-link.service';
import type { IAttachmentRepository } from '@domain/repositories/attachment.repo.interface';
import type { IAttachmentLinkRepository } from '@domain/repositories/attachment-link.repo.interface';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Attachment } from '@domain/entities/attachment.entity';
import type { AttachmentLink } from '@domain/entities/attachment-link.entity';
import { NotFoundError } from '@intterra/errors';

function createMockPrincipal(overrides: Partial<Principal> = {}): Principal {
  return {
    authenticated: true,
    userId: new UUID(),
    tenantId: new UUID(),
    ...overrides,
  };
}

function createMockAttachment(overrides: Partial<Attachment> = {}): Attachment {
  return {
    id: new UUID(),
    tenantId: new UUID(),
    fileName: 'test.pdf',
    contentType: 'application/pdf',
    fileSize: 1024,
    storageUri: 'https://storage.blob.core.windows.net/files/test.pdf',
    fileHash: 'abcd1234',
    fileDescription: undefined,
    deleted: false,
    version: 1,
    createdAt: new Date(),
    modifiedAt: new Date(),
    createdBy: new UUID(),
    modifiedBy: new UUID(),
    ...overrides,
  } as Attachment;
}

function createMockAttachmentLink(overrides: Partial<AttachmentLink> = {}): AttachmentLink {
  return {
    id: new UUID(),
    tenantId: new UUID(),
    attachmentId: new UUID(),
    entityType: 'IncidentReport',
    entityId: new UUID(),
    metadata: null,
    deleted: false,
    version: 1,
    createdAt: new Date(),
    modifiedAt: new Date(),
    createdBy: new UUID(),
    modifiedBy: new UUID(),
    ...overrides,
  } as AttachmentLink;
}

describe('AttachmentLinkService', () => {
  let service: AttachmentLinkService;
  let attachmentRepository: MockedObject<IAttachmentRepository>;
  let attachmentLinkRepository: MockedObject<IAttachmentLinkRepository>;
  let authorizationService: MockedObject<IAuthorizationService>;
  let principal: Principal;

  beforeEach(() => {
    attachmentRepository = {
      findById: vi.fn(),
    } as unknown as MockedObject<IAttachmentRepository>;

    attachmentLinkRepository = {
      create: vi.fn(),
      findById: vi.fn(),
      findByEntity: vi.fn(),
      findByAttachment: vi.fn(),
      softDelete: vi.fn(),
    } as unknown as MockedObject<IAttachmentLinkRepository>;

    authorizationService = {
      enforceOrThrow: vi.fn(),
    } as unknown as MockedObject<IAuthorizationService>;

    service = new AttachmentLinkService(
      attachmentRepository,
      attachmentLinkRepository,
      authorizationService,
    );

    principal = createMockPrincipal();
  });

  describe('createAttachmentLink', () => {
    it('should create attachment link for valid attachment', async () => {
      const attachmentId = new UUID();
      const entityId = new UUID();
      const entityType = 'IncidentReport';
      const metadata = { field: 'value' };

      const mockAttachment = createMockAttachment({ id: attachmentId });
      const mockLink = createMockAttachmentLink({
        attachmentId,
        entityType,
        entityId,
        metadata,
      });

      attachmentRepository.findById.mockResolvedValue(mockAttachment);
      attachmentLinkRepository.create.mockResolvedValue(mockLink);

      const result = await service.createAttachmentLink(
        attachmentId,
        entityType,
        entityId,
        metadata,
        principal,
      );

      expect(result).toEqual(mockLink);
      expect(authorizationService.enforceOrThrow).toHaveBeenCalled();
      expect(attachmentRepository.findById).toHaveBeenCalledWith(attachmentId, principal);
      expect(attachmentLinkRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          attachmentId,
          entityType,
          entityId,
          metadata,
        }),
        principal,
      );
    });

    it('should throw NotFoundError when attachment does not exist', async () => {
      const attachmentId = new UUID();
      const entityId = new UUID();

      attachmentRepository.findById.mockResolvedValue(null);

      await expect(
        service.createAttachmentLink(
          attachmentId,
          'IncidentReport',
          entityId,
          undefined,
          principal,
        ),
      ).rejects.toThrow(NotFoundError);
    });

    it('should enforce authorization for link create', async () => {
      const attachmentId = new UUID();
      const entityId = new UUID();

      authorizationService.enforceOrThrow.mockRejectedValue(new Error('Unauthorized'));

      await expect(
        service.createAttachmentLink(
          attachmentId,
          'IncidentReport',
          entityId,
          undefined,
          principal,
        ),
      ).rejects.toThrow('Unauthorized');
    });
  });

  describe('getEntityAttachments', () => {
    it('should return attachments linked to entity grouped by attachment', async () => {
      const entityId = new UUID();
      const entityType = 'IncidentReport';

      const attachment1 = createMockAttachment();
      const attachment2 = createMockAttachment();
      const link1 = createMockAttachmentLink({
        attachmentId: attachment1.id,
        entityId,
        entityType,
      });
      const link2 = createMockAttachmentLink({
        attachmentId: attachment2.id,
        entityId,
        entityType,
      });

      attachmentLinkRepository.findByEntity.mockResolvedValue([link1, link2]);
      attachmentRepository.findById
        .mockResolvedValueOnce(attachment1)
        .mockResolvedValueOnce(attachment2);

      const result = await service.getEntityAttachments(entityType, entityId, principal);

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({ attachment: attachment1, links: [link1] });
      expect(result[1]).toEqual({ attachment: attachment2, links: [link2] });
      expect(authorizationService.enforceOrThrow).toHaveBeenCalled();
    });

    it('should group multiple links for the same attachment', async () => {
      const entityId = new UUID();
      const entityType = 'IncidentReport';

      const attachment = createMockAttachment();
      const link1 = createMockAttachmentLink({
        attachmentId: attachment.id,
        entityId,
        entityType,
        metadata: { category: 'evidence' },
      });
      const link2 = createMockAttachmentLink({
        attachmentId: attachment.id,
        entityId,
        entityType,
        metadata: { category: 'report' },
      });

      attachmentLinkRepository.findByEntity.mockResolvedValue([link1, link2]);
      attachmentRepository.findById.mockResolvedValue(attachment);

      const result = await service.getEntityAttachments(entityType, entityId, principal);

      expect(result).toHaveLength(1);
      expect(result[0].attachment).toEqual(attachment);
      expect(result[0].links).toHaveLength(2);
      expect(result[0].links).toContain(link1);
      expect(result[0].links).toContain(link2);
    });

    it('should filter out null attachments', async () => {
      const entityId = new UUID();
      const entityType = 'IncidentReport';

      const attachment1 = createMockAttachment();
      const link1 = createMockAttachmentLink({
        attachmentId: attachment1.id,
        entityId,
        entityType,
      });
      const link2 = createMockAttachmentLink({ entityId, entityType });

      attachmentLinkRepository.findByEntity.mockResolvedValue([link1, link2]);
      attachmentRepository.findById.mockResolvedValueOnce(attachment1).mockResolvedValueOnce(null);

      const result = await service.getEntityAttachments(entityType, entityId, principal);

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({ attachment: attachment1, links: [link1] });
    });

    it('should return empty array when no links exist', async () => {
      const entityId = new UUID();
      const entityType = 'IncidentReport';

      attachmentLinkRepository.findByEntity.mockResolvedValue([]);

      const result = await service.getEntityAttachments(entityType, entityId, principal);

      expect(result).toEqual([]);
    });
  });

  describe('removeAttachmentLink', () => {
    it('should remove attachment link when valid', async () => {
      const attachmentId = new UUID();
      const linkId = new UUID();
      const mockLink = createMockAttachmentLink({ id: linkId, attachmentId });

      attachmentLinkRepository.findById.mockResolvedValue(mockLink);

      await service.removeAttachmentLink(attachmentId, linkId, principal);

      expect(attachmentLinkRepository.softDelete).toHaveBeenCalledWith(linkId, principal);
    });

    it('should throw NotFoundError when link does not exist', async () => {
      const attachmentId = new UUID();
      const linkId = new UUID();

      attachmentLinkRepository.findById.mockResolvedValue(null);

      await expect(service.removeAttachmentLink(attachmentId, linkId, principal)).rejects.toThrow(
        NotFoundError,
      );
    });

    it('should throw NotFoundError when link belongs to different attachment', async () => {
      const attachmentId = new UUID();
      const linkId = new UUID();
      const differentAttachmentId = new UUID();
      const mockLink = createMockAttachmentLink({
        id: linkId,
        attachmentId: differentAttachmentId,
      });

      attachmentLinkRepository.findById.mockResolvedValue(mockLink);

      await expect(service.removeAttachmentLink(attachmentId, linkId, principal)).rejects.toThrow(
        NotFoundError,
      );
    });

    it('should enforce authorization for link delete', async () => {
      const attachmentId = new UUID();
      const linkId = new UUID();
      const mockLink = createMockAttachmentLink({ id: linkId, attachmentId });

      attachmentLinkRepository.findById.mockResolvedValue(mockLink);
      authorizationService.enforceOrThrow.mockRejectedValue(new Error('Unauthorized'));

      await expect(service.removeAttachmentLink(attachmentId, linkId, principal)).rejects.toThrow(
        'Unauthorized',
      );
    });
  });
});
