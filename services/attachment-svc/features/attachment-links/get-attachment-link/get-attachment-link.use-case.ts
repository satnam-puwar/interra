import type { AttachmentLink } from '@domain/entities';
import type { IAttachmentLinkRepository, IAttachmentRepository } from '@domain/repositories';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz/';
import { NotFoundError } from '@intterra/errors';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'attachment-link.get' as const;

export type Request = {
  attachmentId: UUID;
};

export type Response = AttachmentLink[];

export type Deps = {
  attachmentRepository: IAttachmentRepository;
  attachmentLinkRepository: IAttachmentLinkRepository;
  authorizationService: IAuthorizationService;
};

export class GetAttachmentLinks implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;
  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { attachmentId } = request;
    const { attachmentRepository, attachmentLinkRepository } = this.deps;

    // Check read permissions
    await this.enforceAttachmentLinksRead(principal, attachmentId, resolvedTenantId);

    // Verify attachment exists
    const attachment = await attachmentRepository.findById(attachmentId, resolvedTenantId);

    if (!attachment) {
      throw new NotFoundError(`Attachment with id ${attachmentId.attributes.value} not found`);
    }

    return await attachmentLinkRepository.findByAttachment(attachmentId, resolvedTenantId);
  };

  private async enforceAttachmentLinksRead(principal: Principal, attachmentId: UUID, tenantId: UUID): Promise<void> {
    const resource: Resource = {
      kind: 'attachment-link',
      id: attachmentId.attributes.value,
      tenant: tenantId,
      service: SERVICE_NAME,
    };
    const { authorizationService } = this.deps;
    await authorizationService.enforceOrThrow(principal, 'attachment-link:read', resource);
  }
}

export const makeGetAttachmentLinks = (deps: Deps): GetAttachmentLinks => new GetAttachmentLinks(deps);
