import type { IAuthorizationService, Principal } from '@intterra/authz';
import { BadValueError, NotFoundError } from '@intterra/errors';
import { createPinoLoggingContext } from '@intterra/shared-domain/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IAttachmentLinkRepository, IAttachmentRepository } from '@src/domain/repositories';
import {
  createMockAttachment,
  createMockAttachmentLink,
  createMockAttachmentLinkRepository,
  createMockAttachmentRepository,
  createMockAuthorizationService,
  createMockPrincipal,
} from '@src/tests/fixtures';
import type { MockedObject } from 'vitest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { DeleteAttachment } from './delete-attachment.use-case';
import { makeDeleteAttachment } from './delete-attachment.use-case';

describe('DeleteAttachment', () => {
  let useCase: DeleteAttachment;
  let attachmentRepository: MockedObject<IAttachmentRepository>;
  let attachmentLinkRepository: MockedObject<IAttachmentLinkRepository>;
  let authorizationService: MockedObject<IAuthorizationService>;
  let principal: Principal;

  beforeEach(() => {
    attachmentRepository = createMockAttachmentRepository();
    attachmentLinkRepository = createMockAttachmentLinkRepository();
    authorizationService = createMockAuthorizationService();

    useCase = makeDeleteAttachment({
      attachmentRepository,
      attachmentLinkRepository,
      authorizationService,
    });

    principal = createMockPrincipal();
  });

  describe('deleteAttachment', () => {
    it('should soft delete attachment when no active links exist', async () => {
      const attachmentId = new UUID();
      const mockAttachment = createMockAttachment({}, { id: attachmentId });

      attachmentRepository.findById.mockResolvedValue(mockAttachment);
      attachmentLinkRepository.findByAttachment.mockResolvedValue([]);

      await useCase.handle(
        {
          principal,
          logger: createPinoLoggingContext().logger,
          resolvedTenantId: principal.tenantId,
        },
        { id: attachmentId },
      );

      expect(attachmentRepository.delete).toHaveBeenCalledWith(
        attachmentId,
        principal,
        principal.tenantId,
      );
    });

    it('should throw BadValueError when active links exist', async () => {
      const attachmentId = new UUID();
      const mockAttachment = createMockAttachment({}, { id: attachmentId });
      const mockLink = createMockAttachmentLink();

      attachmentRepository.findById.mockResolvedValue(mockAttachment);
      attachmentLinkRepository.findByAttachment.mockResolvedValue([mockLink]);

      await expect(
        useCase.handle(
          {
            principal,
            logger: createPinoLoggingContext().logger,
            resolvedTenantId: principal.tenantId,
          },
          { id: attachmentId },
        ),
      ).rejects.toThrow(BadValueError);
      expect(attachmentRepository.delete).not.toHaveBeenCalled();
    });

    it('should throw NotFoundError when attachment does not exist', async () => {
      const attachmentId = new UUID();

      attachmentRepository.findById.mockResolvedValue(null);

      await expect(
        useCase.handle(
          {
            principal,
            logger: createPinoLoggingContext().logger,
            resolvedTenantId: principal.tenantId,
          },
          { id: attachmentId },
        ),
      ).rejects.toThrow(NotFoundError);
    });
  });
});
