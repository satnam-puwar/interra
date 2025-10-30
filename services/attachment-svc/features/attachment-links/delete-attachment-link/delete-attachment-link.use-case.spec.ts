import type { IAttachmentLinkRepository } from '@domain/repositories';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { BadValueError, NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  createMockAttachmentLink,
  createMockAttachmentLinkRepository,
  createMockAuthorizationService,
  createMockPrincipal,
} from '@src/tests/fixtures';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it } from 'vitest';
import { DeleteAttachmentLinkUseCase } from './delete-attachment-link.use-case';

describe('DeleteAttachmentLinkUseCase', () => {
  let useCase: DeleteAttachmentLinkUseCase;
  let attachmentLinkRepository: MockedObject<IAttachmentLinkRepository>;
  let authorizationService: MockedObject<IAuthorizationService>;
  let principal: Principal;

  beforeEach(() => {
    attachmentLinkRepository = createMockAttachmentLinkRepository();
    authorizationService = createMockAuthorizationService();
    principal = createMockPrincipal();

    useCase = new DeleteAttachmentLinkUseCase(attachmentLinkRepository, authorizationService);
  });

  describe('removeAttachmentLink', () => {
    it('should remove attachment link when valid', async () => {
      const attachmentId = new UUID();
      const linkId = new UUID();
      const mockLink = createMockAttachmentLink({ attachmentId }, { id: linkId });

      attachmentLinkRepository.findById.mockResolvedValue(mockLink);

      await useCase.execute({
        data: { attachmentId, linkId },
        context: { principal, tenantId: principal.tenantId },
      });

      expect(attachmentLinkRepository.delete).toHaveBeenCalledWith(
        linkId,
        principal,
        principal.tenantId,
      );
    });

    it('should throw NotFoundError when link does not exist', async () => {
      const attachmentId = new UUID();
      const linkId = new UUID();

      attachmentLinkRepository.findById.mockResolvedValue(null);

      await expect(
        useCase.execute({
          data: { attachmentId, linkId },
          context: { principal, tenantId: principal.tenantId },
        }),
      ).rejects.toThrow(NotFoundError);
    });

    it('should throw BadValueError when link belongs to different attachment', async () => {
      const attachmentId = new UUID();
      const linkId = new UUID();
      const differentAttachmentId = new UUID();
      const mockLink = createMockAttachmentLink(
        {
          attachmentId: differentAttachmentId,
        },
        {
          id: linkId,
        },
      );

      attachmentLinkRepository.findById.mockResolvedValue(mockLink);

      await expect(
        useCase.execute({
          data: { attachmentId, linkId },
          context: { principal, tenantId: principal.tenantId },
        }),
      ).rejects.toThrow(BadValueError);
    });

    it('should enforce authorization for link delete', async () => {
      const attachmentId = new UUID();
      const linkId = new UUID();
      const mockLink = createMockAttachmentLink({ attachmentId }, { id: linkId });

      attachmentLinkRepository.findById.mockResolvedValue(mockLink);
      authorizationService.enforceOrThrow.mockRejectedValue(new Error('Unauthorized'));

      await expect(
        useCase.execute({
          data: { attachmentId, linkId },
          context: { principal, tenantId: principal.tenantId },
        }),
      ).rejects.toThrow('Unauthorized');
    });
  });
});
