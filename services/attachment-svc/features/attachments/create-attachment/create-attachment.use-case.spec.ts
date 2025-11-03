import type { IFileValidationService, IStorageClient } from '@domain/interfaces';
import type { IAttachmentLinkRepository, IAttachmentRepository } from '@domain/repositories';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { createPinoLoggingContext } from '@intterra/shared-domain/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  createMockAttachment,
  createMockAttachmentLink,
  createMockAttachmentLinkRepository,
  createMockAttachmentRepository,
  createMockAuthorizationService,
  createMockFileValidationService,
  createMockPrincipal,
  createMockStorageClient,
} from '@src/tests/fixtures';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { CreateAttachment } from './create-attachment.use-case';
import { makeCreateAttachment } from './create-attachment.use-case';

describe('CreateAttachment', () => {
  let useCase: CreateAttachment;
  let attachmentRepository: MockedObject<IAttachmentRepository>;
  let attachmentLinkRepository: MockedObject<IAttachmentLinkRepository>;
  let authorizationService: MockedObject<IAuthorizationService>;
  let storageClient: MockedObject<IStorageClient>;
  let fileValidationService: MockedObject<IFileValidationService>;
  let principal: Principal;

  beforeEach(() => {
    attachmentRepository = createMockAttachmentRepository();
    attachmentLinkRepository = createMockAttachmentLinkRepository();
    authorizationService = createMockAuthorizationService();
    storageClient = createMockStorageClient();
    fileValidationService = createMockFileValidationService();

    useCase = makeCreateAttachment({
      attachmentRepository,
      attachmentLinkRepository,
      authorizationService,
      storageClient,
      fileValidationService,
    });

    principal = createMockPrincipal();
  });

  describe('createAttachment', () => {
    it('should create a new attachment when file does not exist', async () => {
      const request = {
        fileName: 'test.pdf',
        contentType: 'application/pdf',
        fileBuffer: Buffer.from('test content'),
        fileDescription: 'Test file',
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

      const result = await useCase.handle(
        {
          principal,
          logger: createPinoLoggingContext().logger,
          resolvedTenantId: principal.tenantId,
        },
        request,
      );

      expect(result.attachment).toEqual(mockAttachment);
      expect(result.link).toBeUndefined();
      expect(fileValidationService.validateFile).toHaveBeenCalled();
      expect(storageClient.calculateSHA256).toHaveBeenCalled();
      expect(storageClient.uploadFile).toHaveBeenCalled();
      expect(attachmentRepository.create).toHaveBeenCalled();
    });

    it('should reuse existing attachment when file hash matches', async () => {
      const request = {
        fileName: 'test.pdf',
        contentType: 'application/pdf',
        fileBuffer: Buffer.from('test content'),
        fileDescription: 'Test file',
        createdBy: principal.userId,
      };

      const existingAttachment = createMockAttachment();

      fileValidationService.validateFile.mockResolvedValue(undefined);
      storageClient.calculateSHA256.mockResolvedValue('hash123');
      attachmentRepository.findByHash.mockResolvedValue(existingAttachment);

      const result = await useCase.handle(
        {
          principal,
          logger: createPinoLoggingContext().logger,
          resolvedTenantId: principal.tenantId,
        },
        request,
      );

      expect(result.attachment).toEqual(existingAttachment);
      expect(storageClient.uploadFile).not.toHaveBeenCalled();
      expect(attachmentRepository.create).not.toHaveBeenCalled();
    });

    it('should create entity link when entityType and entityId are provided', async () => {
      const entityId = new UUID();
      const request = {
        fileName: 'test.pdf',
        contentType: 'application/pdf',
        fileBuffer: Buffer.from('test content'),
        fileDescription: 'Test file',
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

      const result = await useCase.handle(
        {
          principal,
          logger: createPinoLoggingContext().logger,
          resolvedTenantId: principal.tenantId,
        },
        request,
      );

      expect(result.attachment).toEqual(mockAttachment);
      expect(result.link).toEqual(mockLink);
      expect(attachmentLinkRepository.create).toHaveBeenCalled();
    });

    it('should enforce authorization for attachment create', async () => {
      const request = {
        fileName: 'test.pdf',
        contentType: 'application/pdf',
        fileBuffer: Buffer.from('test content'),
        fileDescription: 'Test file',
        createdBy: principal.userId,
      };

      authorizationService.enforceOrThrow.mockRejectedValue(new Error('Unauthorized'));

      await expect(
        useCase.handle(
          {
            principal,
            logger: createPinoLoggingContext().logger,
            resolvedTenantId: principal.tenantId,
          },
          request,
        ),
      ).rejects.toThrow('Unauthorized');
    });
  });
});
