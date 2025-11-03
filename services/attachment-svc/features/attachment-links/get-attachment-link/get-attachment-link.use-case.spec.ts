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
import type { GetAttachmentLinks } from './get-attachment-link.use-case';
import { makeGetAttachmentLinks } from './get-attachment-link.use-case';

describe('GetAttachmentLinks', () => {
  let useCase: GetAttachmentLinks;
  let attachmentRepository: MockedObject<IAttachmentRepository>;
  let attachmentLinkRepository: MockedObject<IAttachmentLinkRepository>;
  let authorizationService: MockedObject<IAuthorizationService>;
  let principal: Principal;

  beforeEach(() => {
    attachmentRepository = createMockAttachmentRepository();
    attachmentLinkRepository = createMockAttachmentLinkRepository();
    authorizationService = createMockAuthorizationService();
    principal = createMockPrincipal();

    useCase = makeGetAttachmentLinks({
      attachmentRepository,
      attachmentLinkRepository,
      authorizationService,
    });
  });

  it('should return attachment links when attachment exists and authorization passes', async () => {
    const attachmentId = new UUID();
    const { tenantId } = principal;
    const mockAttachment = createMockAttachment({ tenantId }, { id: attachmentId });
    const mockLinks = [createMockAttachmentLink({ attachmentId, tenantId })];

    attachmentRepository.findById.mockResolvedValue(mockAttachment);
    attachmentLinkRepository.findByAttachment.mockResolvedValue(mockLinks);
    authorizationService.enforceOrThrow.mockResolvedValue(undefined);

    const result = await useCase.handle(
      {
        principal,
        logger: createPinoLoggingContext().logger,
        resolvedTenantId: tenantId,
      },
      { attachmentId },
    );

    expect(attachmentRepository.findById).toHaveBeenCalledWith(attachmentId, tenantId);
    expect(authorizationService.enforceOrThrow).toHaveBeenCalled();
    expect(attachmentLinkRepository.findByAttachment).toHaveBeenCalledWith(attachmentId, tenantId);
    expect(result).toEqual(mockLinks);
  });

  it('should throw NotFoundError if attachment does not exist', async () => {
    const attachmentId = new UUID();
    attachmentRepository.findById.mockResolvedValue(null);

    await expect(
      useCase.handle(
        {
          principal,
          logger: createPinoLoggingContext().logger,
          resolvedTenantId: principal.tenantId,
        },
        { attachmentId },
      ),
    ).rejects.toThrow(NotFoundError);

    expect(authorizationService.enforceOrThrow).toHaveBeenCalled();
    expect(attachmentRepository.findById).toHaveBeenCalled();
    expect(attachmentLinkRepository.findByAttachment).not.toHaveBeenCalled();
  });

  it('should use provided tenantId if present', async () => {
    const attachmentId = new UUID();
    const customTenantId = new UUID();
    const mockAttachment = createMockAttachment({ tenantId: customTenantId }, { id: attachmentId });
    const mockLinks = [createMockAttachmentLink({ attachmentId, tenantId: customTenantId })];

    attachmentRepository.findById.mockResolvedValue(mockAttachment);
    attachmentLinkRepository.findByAttachment.mockResolvedValue(mockLinks);
    authorizationService.enforceOrThrow.mockResolvedValue(undefined);

    const result = await useCase.handle(
      {
        principal,
        logger: createPinoLoggingContext().logger,
        resolvedTenantId: customTenantId,
      },
      { attachmentId },
    );

    expect(attachmentRepository.findById).toHaveBeenCalledWith(attachmentId, customTenantId);
    expect(authorizationService.enforceOrThrow).toHaveBeenCalled();
    expect(attachmentLinkRepository.findByAttachment).toHaveBeenCalledWith(
      attachmentId,
      customTenantId,
    );
    expect(result).toEqual(mockLinks);
  });

  it('should propagate errors from authorizationService', async () => {
    const attachmentId = new UUID();
    const { tenantId } = principal;
    const mockAttachment = createMockAttachment({ tenantId }, { id: attachmentId });

    attachmentRepository.findById.mockResolvedValue(mockAttachment);
    authorizationService.enforceOrThrow.mockRejectedValue(new Error('Forbidden'));

    await expect(
      useCase.handle(
        {
          principal,
          logger: createPinoLoggingContext().logger,
          resolvedTenantId: tenantId,
        },
        { attachmentId },
      ),
    ).rejects.toThrowError('Forbidden');

    expect(attachmentRepository.findById).not.toHaveBeenCalled();
    expect(authorizationService.enforceOrThrow).toHaveBeenCalled();
    expect(attachmentLinkRepository.findByAttachment).not.toHaveBeenCalled();
  });
});
