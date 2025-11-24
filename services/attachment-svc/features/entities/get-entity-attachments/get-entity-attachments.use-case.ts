import type { Attachment, AttachmentLink } from '@domain/entities';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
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

    const links = await attachmentLinkRepository.findByEntity(entityType, entityId, resolvedTenantId);

    // Collect unique attachment IDs
    const uniqueAttachmentIds = new Set<string>();
    for (const link of links) {
      uniqueAttachmentIds.add(link.attributes.attachmentId.attributes.value);
    }

    // Batch fetch all attachments in a single query
    const attachmentIdsArray = Array.from(uniqueAttachmentIds).map(id => new UUID(id));
    const attachments = await attachmentRepository.findByIds(attachmentIdsArray, resolvedTenantId);

    // Build map of attachments and associate links
    const attachmentMap = new Map<string, { attachment: Attachment; links: AttachmentLink[] }>();
    for (const attachment of attachments) {
      attachmentMap.set(attachment.id.attributes.value, { attachment, links: [] });
    }

    // Associate links with their attachments
    for (const link of links) {
      const attachmentIdStr = link.attributes.attachmentId.attributes.value;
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

export const makeGetEntityAttachments = (deps: Deps): GetEntityAttachments => new GetEntityAttachments(deps);
