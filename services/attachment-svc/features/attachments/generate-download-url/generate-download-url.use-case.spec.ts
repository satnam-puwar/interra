import type { IStorageClient } from '@domain/interfaces';
import type { IAttachmentRepository } from '@domain/repositories/attachment.repo.interface';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  createMockAttachment,
  createMockAttachmentRepository,
  createMockAuthorizationService,
  createMockPrincipal,
  createMockStorageClient,
} from '@src/tests/fixtures';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it } from 'vitest';
import { GenerateDownloadUrlUseCase } from './generate-download-url.use-case';

describe('GenerateDownloadUrlUseCase', () => {
  let useCase: GenerateDownloadUrlUseCase;
  let attachmentRepository: MockedObject<IAttachmentRepository>;
  let authorizationService: MockedObject<IAuthorizationService>;
  let storageClient: MockedObject<IStorageClient>;
  let principal: Principal;

  beforeEach(() => {
    attachmentRepository = createMockAttachmentRepository();
    authorizationService = createMockAuthorizationService();
    storageClient = createMockStorageClient();

    useCase = new GenerateDownloadUrlUseCase(
      attachmentRepository,
      storageClient,
      authorizationService,
    );

    principal = createMockPrincipal();
  });

  describe('generateDownloadUrl', () => {
    it('should generate download URL for existing attachment', async () => {
      const attachmentId = new UUID();
      const mockAttachment = createMockAttachment({}, { id: attachmentId });
      const expiresInSeconds = 3600;

      attachmentRepository.findById.mockResolvedValue(mockAttachment);
      storageClient.generateDownloadUrl.mockResolvedValue('https://download.url/test.pdf');

      const result = await useCase.execute({
        id: attachmentId,
        expiresInSeconds,
        contentDisposition: 'attachment',
        principal,
      });

      expect(result.downloadUrl).toBe('https://download.url/test.pdf');
      expect(result.attachment).toEqual(mockAttachment);
      expect(result.expiresAt).toBeInstanceOf(Date);
      expect(storageClient.generateDownloadUrl).toHaveBeenCalledWith(
        mockAttachment.attributes.storageUri,
        expect.objectContaining({
          expiresInSeconds,
          contentDisposition: 'attachment; filename="test.pdf"',
        }),
      );
    });

    it('should throw NotFoundError when attachment does not exist', async () => {
      const attachmentId = new UUID();

      attachmentRepository.findById.mockResolvedValue(null);

      await expect(
        useCase.execute({
          id: attachmentId,
          expiresInSeconds: 3600,
          contentDisposition: 'attachment',
          principal,
        }),
      ).rejects.toThrow(NotFoundError);
    });
  });
});
