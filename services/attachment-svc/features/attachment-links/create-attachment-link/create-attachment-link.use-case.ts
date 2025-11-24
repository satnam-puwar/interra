import type { AttachmentLink } from '@domain/entities';
import type { IAttachmentLinkRepository, IAttachmentRepository } from '@domain/repositories';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'attachment-link.create' as const;

export type Request = {
  attachmentId: UUID;
  entityType: string;
  entityId: UUID;
  metadata: Record<string, unknown> | undefined;
};

export type Response = AttachmentLink;

export type Deps = {
  attachmentRepository: IAttachmentRepository;
  attachmentLinkRepository: IAttachmentLinkRepository;
  authorizationService: IAuthorizationService;
};

export class CreateAttachmentLink implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;
  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { attachmentId, entityType, entityId, metadata } = request;
    const { attachmentRepository, attachmentLinkRepository } = this.deps;

    await this.enforceAttachmentLinkCreate(principal, entityType, entityId, resolvedTenantId);

    // Verify attachment exists and is accessible
    const attachment = await attachmentRepository.findById(attachmentId, resolvedTenantId);

    if (!attachment) {
      throw new NotFoundError(`Attachment with id ${attachmentId.attributes.value} not found`);
    }

    return await attachmentLinkRepository.create({
      tenantId: resolvedTenantId,
      attachmentId,
      entityType,
      entityId,
      metadata,
      createdBy: principal.userId,
    });
  };

  private async enforceAttachmentLinkCreate(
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
    await authorizationService.enforceOrThrow(principal, 'attachment-link:create', resource);
  }
}

export const makeCreateAttachmentLink = (deps: Deps): CreateAttachmentLink => new CreateAttachmentLink(deps);
