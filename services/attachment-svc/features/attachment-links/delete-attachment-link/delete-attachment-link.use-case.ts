import type { IAttachmentLinkRepository } from '@domain/repositories';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import { BadValueError, NotFoundError } from '@intterra/errors';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'attachment-link.delete' as const;

export type Request = {
  attachmentId: UUID;
  linkId: UUID;
};

export type Response = void;

export type Deps = {
  attachmentLinkRepository: IAttachmentLinkRepository;
  authorizationService: IAuthorizationService;
};

export class DeleteAttachmentLink implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;
  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { attachmentId, linkId } = request;
    const { attachmentLinkRepository } = this.deps;

    const link = await attachmentLinkRepository.findById(linkId, resolvedTenantId);
    if (!link) {
      throw new NotFoundError(`AttachmentLink with id ${linkId.attributes.value} not found`);
    }

    if (!link.attributes.attachmentId.equals(attachmentId)) {
      throw new BadValueError(
        `AttachmentLink ${linkId.attributes.value} does not belong to attachment ${attachmentId.attributes.value}`,
      );
    }

    await this.enforceAttachmentLinkDelete(
      principal,
      link.attributes.entityType,
      link.attributes.entityId,
      resolvedTenantId,
    );

    await attachmentLinkRepository.delete(linkId, principal, resolvedTenantId);
  };

  private async enforceAttachmentLinkDelete(
    principal: Principal,
    entityType: string,
    entityId: UUID,
    tenantId: UUID,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'attachment-link',
      id: `${entityType}:${entityId.attributes.value}`,
      tenant: tenantId,
      service: SERVICE_NAME,
    };
    const { authorizationService } = this.deps;
    await authorizationService.enforceOrThrow(principal, 'attachment-link:delete', resource);
  }
}

export const makeDeleteAttachmentLink = (deps: Deps): DeleteAttachmentLink => new DeleteAttachmentLink(deps);
