import type { IAttachmentLinkRepository, IAttachmentRepository } from '@domain/repositories/';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import { BadValueError, NotFoundError } from '@intterra/errors';
import type { Ctx, Handler, KeyedUseCase } from '@intterra/shared-domain/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'attachment.delete' as const;

export type Request = {
  id: UUID;
};

export type Response = void;

export type Deps = {
  attachmentRepository: IAttachmentRepository;
  attachmentLinkRepository: IAttachmentLinkRepository;
  authorizationService: IAuthorizationService;
};

export class DeleteAttachment implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;
  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { id } = request;
    const { attachmentRepository, attachmentLinkRepository, authorizationService } = this.deps;

    await DeleteAttachment.enforceAttachmentDelete(
      principal,
      id,
      resolvedTenantId,
      authorizationService,
    );

    const attachment = await attachmentRepository.findById(id, resolvedTenantId);
    if (attachment === null) {
      throw new NotFoundError(`Attachment with id ${id.attributes.value} not found`);
    }

    // Check for active links
    const activeLinks = await attachmentLinkRepository.findByAttachment(id, resolvedTenantId);
    if (activeLinks.length > 0) {
      throw new BadValueError('Cannot delete attachment with active entity links');
    }

    // Soft delete attachment
    await attachmentRepository.delete(id, principal, resolvedTenantId);

    // Note: Physical file deletion should be done via background job for safety
  };

  private static async enforceAttachmentDelete(
    principal: Principal,
    attachmentId: UUID,
    tenantId: UUID,
    authorizationService: IAuthorizationService,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'attachment',
      id: attachmentId.attributes.value,
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `/tenant/${tenantId.attributes.value}/attachments/${attachmentId.attributes.value}`,
    };
    await authorizationService.enforceOrThrow(principal, 'attachment:delete', resource);
  }
}

export const makeDeleteAttachment = (deps: Deps): DeleteAttachment => new DeleteAttachment(deps);
