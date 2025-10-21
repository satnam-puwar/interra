import type { MockedObject } from 'vitest';
import { describe, it, beforeEach, expect, vi } from 'vitest';
import { AttachmentService } from './attachment.service';
import type { IAttachmentRepository } from '../../domain/repositories/attachment.repo.interface';
import type { IAttachmentLinkRepository } from '../../domain/repositories/attachment-link.repo.interface';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import type { AzureBlobStorageClient } from '../../infrastructure/storage/azure-blob-storage';
import type { IFileValidationService } from '../../domain/interfaces';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { Attachment, CreateAttachmentRequest } from '../../domain/entities/attachment.entity';
import type { AttachmentLink } from '../../domain/entities/attachment-link.entity';
import { NotFoundError, BadValueError } from '@intterra/errors';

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

describe('AttachmentService', () => {
  let service: AttachmentService;
  let attachmentRepository: MockedObject<IAttachmentRepository>;
  let attachmentLinkRepository: MockedObject<IAttachmentLinkRepository>;
  let authorizationService: MockedObject<IAuthorizationService>;
  let storageClient: MockedObject<AzureBlobStorageClient>;
  let fileValidationService: MockedObject<IFileValidationService>;
  let principal: Principal;

  beforeEach(() => {
    attachmentRepository = {
      findById: vi.fn(),
      findByHash: vi.fn(),
      create: vi.fn(),
      softDelete: vi.fn(),
      findMany: vi.fn(),
    } as unknown as MockedObject<IAttachmentRepository>;

    attachmentLinkRepository = {
      findById: vi.fn(),
      create: vi.fn(),
      findByEntity: vi.fn(),
      findByAttachment: vi.fn(),
      softDelete: vi.fn(),
    } as unknown as MockedObject<IAttachmentLinkRepository>;

    authorizationService = {
      enforceOrThrow: vi.fn(),
    } as unknown as MockedObject<IAuthorizationService>;

    storageClient = {
      calculateSHA256: vi.fn(),
      uploadFile: vi.fn(),
      generateDownloadUrl: vi.fn(),
    } as unknown as MockedObject<AzureBlobStorageClient>;

    fileValidationService = {
      validateFile: vi.fn(),
    } as unknown as MockedObject<IFileValidationService>;

    service = new AttachmentService(
      attachmentRepository,
      attachmentLinkRepository,
      authorizationService,
      storageClient,
      fileValidationService,
    );

    principal = createMockPrincipal();
  });

  describe('createAttachment', () => {
    it('should create a new attachment when file does not exist', async () => {
      const request: CreateAttachmentRequest = {
        fileName: 'test.pdf',
        contentType: 'application/pdf',
        fileBuffer: Buffer.from('test content'),
        fileDescription: 'Test file',
        tenantId: principal.tenantId,
        createdBy: principal.userId,
      };

      const mockAttachment = createMockAttachment();

      fileValidationService.validateFile.mockResolvedValue(undefined);
      storageClient.calculateSHA256.mockResolvedValue('hash123');
      attachmentRepository.findByHash.mockResolvedValue(null);
      storageClient.uploadFile.mockResolvedValue({
        storageUri: 'https://storage.blob.core.windows.net/files/test.pdf',
        contentMd5: 'md5hash',
        eTag: 'etag123',
      });
      attachmentRepository.create.mockResolvedValue(mockAttachment);

      const result = await service.createAttachment(request, principal);

      expect(result.attachment).toEqual(mockAttachment);
      expect(result.link).toBeUndefined();
      expect(fileValidationService.validateFile).toHaveBeenCalled();
      expect(storageClient.calculateSHA256).toHaveBeenCalled();
      expect(storageClient.uploadFile).toHaveBeenCalled();
      expect(attachmentRepository.create).toHaveBeenCalled();
    });

    it('should reuse existing attachment when file hash matches', async () => {
      const request: CreateAttachmentRequest = {
        fileName: 'test.pdf',
        contentType: 'application/pdf',
        fileBuffer: Buffer.from('test content'),
        fileDescription: 'Test file',
        tenantId: principal.tenantId,
        createdBy: principal.userId,
      };

      const existingAttachment = createMockAttachment();

      fileValidationService.validateFile.mockResolvedValue(undefined);
      storageClient.calculateSHA256.mockResolvedValue('hash123');
      attachmentRepository.findByHash.mockResolvedValue(existingAttachment);

      const result = await service.createAttachment(request, principal);

      expect(result.attachment).toEqual(existingAttachment);
      expect(storageClient.uploadFile).not.toHaveBeenCalled();
      expect(attachmentRepository.create).not.toHaveBeenCalled();
    });

    it('should create entity link when entityType and entityId are provided', async () => {
      const entityId = new UUID();
      const request: CreateAttachmentRequest = {
        fileName: 'test.pdf',
        contentType: 'application/pdf',
        fileBuffer: Buffer.from('test content'),
        fileDescription: 'Test file',
        tenantId: principal.tenantId,
        createdBy: principal.userId,
        entityType: 'IncidentReport',
        entityId: entityId,
        linkMetadata: { field: 'value' },
      };

      const mockAttachment = createMockAttachment();
      const mockLink = createMockAttachmentLink();

      fileValidationService.validateFile.mockResolvedValue(undefined);
      storageClient.calculateSHA256.mockResolvedValue('hash123');
      attachmentRepository.findByHash.mockResolvedValue(null);
      storageClient.uploadFile.mockResolvedValue({
        storageUri: 'https://storage.blob.core.windows.net/files/test.pdf',
        contentMd5: 'md5hash',
        eTag: 'etag123',
      });
      attachmentRepository.create.mockResolvedValue(mockAttachment);
      attachmentLinkRepository.create.mockResolvedValue(mockLink);

      const result = await service.createAttachment(request, principal);

      expect(result.attachment).toEqual(mockAttachment);
      expect(result.link).toEqual(mockLink);
      expect(attachmentLinkRepository.create).toHaveBeenCalled();
    });

    it('should enforce authorization for attachment create', async () => {
      const request: CreateAttachmentRequest = {
        fileName: 'test.pdf',
        contentType: 'application/pdf',
        fileBuffer: Buffer.from('test content'),
        fileDescription: 'Test file',
        tenantId: principal.tenantId,
        createdBy: principal.userId,
      };

      authorizationService.enforceOrThrow.mockRejectedValue(new Error('Unauthorized'));

      await expect(service.createAttachment(request, principal)).rejects.toThrow('Unauthorized');
    });
  });

  describe('getAttachment', () => {
    it('should return attachment when found', async () => {
      const attachmentId = new UUID();
      const mockAttachment = createMockAttachment({ id: attachmentId });

      attachmentRepository.findById.mockResolvedValue(mockAttachment);

      const result = await service.getAttachment(attachmentId, principal);

      expect(result).toEqual(mockAttachment);
      expect(authorizationService.enforceOrThrow).toHaveBeenCalled();
    });

    it('should return null when attachment not found', async () => {
      const attachmentId = new UUID();

      attachmentRepository.findById.mockResolvedValue(null);

      const result = await service.getAttachment(attachmentId, principal);

      expect(result).toBeNull();
    });
  });

  describe('generateDownloadUrl', () => {
    it('should generate download URL for existing attachment', async () => {
      const attachmentId = new UUID();
      const mockAttachment = createMockAttachment({ id: attachmentId });
      const expiresInSeconds = 3600;

      attachmentRepository.findById.mockResolvedValue(mockAttachment);
      storageClient.generateDownloadUrl.mockResolvedValue('https://download.url/test.pdf');

      const result = await service.generateDownloadUrl(attachmentId, expiresInSeconds, principal);

      expect(result.downloadUrl).toBe('https://download.url/test.pdf');
      expect(result.attachment).toEqual(mockAttachment);
      expect(result.expiresAt).toBeInstanceOf(Date);
      expect(storageClient.generateDownloadUrl).toHaveBeenCalledWith(
        mockAttachment.storageUri,
        expect.objectContaining({
          expiresInSeconds,
          permissions: 'read',
        }),
      );
    });

    it('should throw NotFoundError when attachment does not exist', async () => {
      const attachmentId = new UUID();

      attachmentRepository.findById.mockResolvedValue(null);

      await expect(
        service.generateDownloadUrl(attachmentId, 3600, principal),
      ).rejects.toThrow(NotFoundError);
    });
  });

  describe('deleteAttachment', () => {
    it('should soft delete attachment when no active links exist', async () => {
      const attachmentId = new UUID();
      const mockAttachment = createMockAttachment({ id: attachmentId });

      attachmentRepository.findById.mockResolvedValue(mockAttachment);
      attachmentLinkRepository.findByAttachment.mockResolvedValue([]);

      await service.deleteAttachment(attachmentId, principal);

      expect(attachmentRepository.softDelete).toHaveBeenCalledWith(attachmentId, principal);
    });

    it('should throw BadValueError when active links exist', async () => {
      const attachmentId = new UUID();
      const mockAttachment = createMockAttachment({ id: attachmentId });
      const mockLink = createMockAttachmentLink();

      attachmentRepository.findById.mockResolvedValue(mockAttachment);
      attachmentLinkRepository.findByAttachment.mockResolvedValue([mockLink]);

      await expect(service.deleteAttachment(attachmentId, principal)).rejects.toThrow(
        BadValueError,
      );
      expect(attachmentRepository.softDelete).not.toHaveBeenCalled();
    });

    it('should throw NotFoundError when attachment does not exist', async () => {
      const attachmentId = new UUID();

      attachmentRepository.findById.mockResolvedValue(null);

      await expect(service.deleteAttachment(attachmentId, principal)).rejects.toThrow(
        NotFoundError,
      );
    });
  });

  describe('searchAttachments', () => {
    it('should search attachments with criteria', async () => {
      const mockAttachments = [createMockAttachment(), createMockAttachment()];
      const mockResult = {
        data: mockAttachments,
        pagination: {
          limit: 10,
          hasMore: false,
          nextCursor: undefined,
          totalCount: 2,
        },
      };

      attachmentRepository.findMany.mockResolvedValue(mockResult);

      const result = await service.searchAttachments(
        {
          tenantId: principal.tenantId,
          contentType: 'application/pdf',
          limit: 10,
          sortOrder: 'desc',
        },
        principal,
      );

      expect(result).toEqual(mockResult);
      expect(attachmentRepository.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          contentType: 'application/pdf',
          tenantId: principal.tenantId,
        }),
        principal,
      );
    });
  });
});
