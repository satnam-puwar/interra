import type { AttachmentLink } from '@domain/entities';
import type { IAttachmentLinkRepository, IAttachmentRepository } from '@domain/repositories';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz/';
import { NotFoundError } from '@intterra/errors';
import type { Ctx as RequestCtx, Handler, KeyedUseCase } from '@intterra/shared-domain/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'attachment-link.create' as const;

export type Ctx = RequestCtx;

export type Request = {
  tenantId: UUID;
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
    const { principal } = ctx;
    const { tenantId, attachmentId, entityType, entityId, metadata } = request;
    const { attachmentRepository, attachmentLinkRepository } = this.deps;

    await this.enforceAttachmentLinkCreate(principal, entityType, entityId, tenantId);

    // Verify attachment exists and is accessible
    const attachment = await attachmentRepository.findById(attachmentId, tenantId);

    if (!attachment) {
      throw new NotFoundError(`Attachment with id ${attachmentId.attributes.value} not found`);
    }

    return await attachmentLinkRepository.create({
      tenantId,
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

export const makeCreateAttachmentLink = (deps: Deps): CreateAttachmentLink =>
  new CreateAttachmentLink(deps);
