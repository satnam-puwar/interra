import type { IAttachmentLinkRepository, IAttachmentRepository } from '@domain/repositories';
import type { IAuthorizationService, Principal } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import { createPinoLoggingContext } from '@intterra/shared-domain/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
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
import type { CreateAttachmentLink } from './create-attachment-link.use-case';
import { makeCreateAttachmentLink } from './create-attachment-link.use-case';

describe('CreateAttachmentLink', () => {
  let useCase: CreateAttachmentLink;
  let attachmentRepository: MockedObject<IAttachmentRepository>;
  let attachmentLinkRepository: MockedObject<IAttachmentLinkRepository>;
  let authorizationService: MockedObject<IAuthorizationService>;
  let principal: Principal;

  beforeEach(() => {
    attachmentRepository = createMockAttachmentRepository();
    attachmentLinkRepository = createMockAttachmentLinkRepository();
    authorizationService = createMockAuthorizationService();
    principal = createMockPrincipal();

    useCase = makeCreateAttachmentLink({
      attachmentRepository,
      attachmentLinkRepository,
      authorizationService,
    });
  });

  describe('createAttachmentLink', () => {
    it('should create attachment link for valid attachment', async () => {
      const attachmentId = new UUID();
      const entityId = new UUID();
      const entityType = 'IncidentReport';
      const metadata = { field: 'value' };

      const mockAttachment = createMockAttachment({}, { id: attachmentId });
      const mockLink = createMockAttachmentLink({
        attachmentId,
        entityType,
        entityId,
        metadata,
      });

      attachmentRepository.findById.mockResolvedValue(mockAttachment);
      attachmentLinkRepository.create.mockResolvedValue(mockLink);

      const result = await useCase.handle(
        {
          principal,
          logger: createPinoLoggingContext().logger,
          resolvedTenantId: principal.tenantId,
        },
        {
          attachmentId,
          entityType,
          entityId,
          metadata,
        },
      );

      expect(result).toEqual(mockLink);
      expect(authorizationService.enforceOrThrow).toHaveBeenCalled();
      expect(attachmentRepository.findById).toHaveBeenCalledWith(attachmentId, principal.tenantId);
      expect(attachmentLinkRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          attachmentId,
          entityType,
          entityId,
          metadata,
        }),
      );
    });

    it('should throw NotFoundError when attachment does not exist', async () => {
      const attachmentId = new UUID();
      const entityId = new UUID();

      attachmentRepository.findById.mockResolvedValue(null);

      await expect(
        useCase.handle(
          {
            principal,
            logger: createPinoLoggingContext().logger,
            resolvedTenantId: principal.tenantId,
          },
          {
            attachmentId,
            entityType: 'IncidentReport',
            entityId,
            metadata: undefined,
          },
        ),
      ).rejects.toThrow(NotFoundError);
    });

    it('should enforce authorization for link create', async () => {
      const attachmentId = new UUID();
      const entityId = new UUID();

      authorizationService.enforceOrThrow.mockRejectedValue(new Error('Unauthorized'));

      await expect(
        useCase.handle(
          {
            principal,
            logger: createPinoLoggingContext().logger,
            resolvedTenantId: principal.tenantId,
          },
          {
            attachmentId,
            entityType: 'IncidentReport',
            entityId,
            metadata: undefined,
          },
        ),
      ).rejects.toThrow('Unauthorized');
    });
  });
});
