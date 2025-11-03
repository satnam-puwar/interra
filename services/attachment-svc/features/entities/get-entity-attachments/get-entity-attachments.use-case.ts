import type { Attachment, AttachmentLink } from '@domain/entities';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { Ctx, Handler, KeyedUseCase } from '@intterra/shared-domain/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { IAttachmentLinkRepository, IAttachmentRepository } from '@src/domain/repositories';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'entity.attachments.get' as const;

export type Request = {
  entityType: string;
  entityId: UUID;
};

export type Response = Array<{
  attachment: Attachment;
  links: AttachmentLink[];
}>;

export type Deps = {
  attachmentRepository: IAttachmentRepository;
  attachmentLinkRepository: IAttachmentLinkRepository;
  authorizationService: IAuthorizationService;
};

export class GetEntityAttachments implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;
  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { entityType, entityId } = request;
    const { attachmentRepository, attachmentLinkRepository, authorizationService } = this.deps;

    await GetEntityAttachments.enforceEntityAttachmentsRead(
      principal,
      entityType,
      entityId,
      resolvedTenantId,
      authorizationService,
    );

    const links = await attachmentLinkRepository.findByEntity(
      entityType,
      entityId,
      resolvedTenantId,
    );

    // Group links by attachment ID
    const attachmentMap = new Map<string, { attachment: Attachment; links: AttachmentLink[] }>();

    for (const link of links) {
      const attachmentIdStr = link.attributes.attachmentId.attributes.value;

      if (!attachmentMap.has(attachmentIdStr)) {
        const attachment = await attachmentRepository.findById(
          link.attributes.attachmentId,
          resolvedTenantId,
        );
        if (attachment) {
          attachmentMap.set(attachmentIdStr, {
            attachment,
            links: [],
          });
        }
      }

      const entry = attachmentMap.get(attachmentIdStr);
      if (entry) {
        entry.links.push(link);
      }
    }

    return Array.from(attachmentMap.values());
  };

  private static async enforceEntityAttachmentsRead(
    principal: Principal,
    entityType: string,
    entityId: UUID,
    tenantId: UUID,
    authorizationService: IAuthorizationService,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'attachment-link',
      id: `${entityType}:${entityId.attributes.value}`,
      tenant: tenantId,
      service: SERVICE_NAME,
    };
    await authorizationService.enforceOrThrow(principal, 'attachment-link:read', resource);
  }
}

export const makeGetEntityAttachments = (deps: Deps): GetEntityAttachments =>
  new GetEntityAttachments(deps);
