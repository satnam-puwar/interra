import type { Principal } from '@intterra/authz';
import type { IAuthorizationService } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { NotFoundError } from '@intterra/errors';
import type { IAttachmentLinkService } from '@domain/interfaces';
import type { IAttachmentRepository } from '@domain/repositories/attachment.repo.interface';
import type { IAttachmentLinkRepository } from '@domain/repositories/attachment-link.repo.interface';
import type { Attachment } from '@domain/entities/attachment.entity';
import type { AttachmentLink } from '@domain/entities/attachment-link.entity';
import type { Resource } from '@intterra/authz';
import { SERVICE_NAME } from '@src/service-name';

export class AttachmentLinkService implements IAttachmentLinkService {
  constructor(
    private readonly attachmentRepository: IAttachmentRepository,
    private readonly attachmentLinkRepository: IAttachmentLinkRepository,
    private readonly authorizationService: IAuthorizationService,
  ) {}

  async createAttachmentLink(
    attachmentId: UUID,
    entityType: string,
    entityId: UUID,
    metadata: Record<string, unknown> | undefined,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<AttachmentLink> {
    const targetTenant = tenantId ?? principal.tenantId;

    await this.enforceAttachmentLinkCreate(principal, entityType, entityId, targetTenant);

    // Verify attachment exists and is accessible
    const attachment = await this.attachmentRepository.findById(attachmentId, principal);
    if (!attachment) {
      throw new NotFoundError(`Attachment with id ${attachmentId.attributes.value} not found`);
    }

    return await this.attachmentLinkRepository.create(
      {
        tenantId: targetTenant,
        attachmentId,
        entityType,
        entityId,
        metadata,
        createdBy: principal.userId,
      },
      principal,
    );
  }

  async getAttachmentLinks(
    attachmentId: UUID,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<AttachmentLink[]> {
    const targetTenant = tenantId ?? principal.tenantId;

    // Verify attachment exists and is accessible
    const attachment = await this.attachmentRepository.findById(attachmentId, principal);
    if (!attachment) {
      throw new NotFoundError(`Attachment with id ${attachmentId.attributes.value} not found`);
    }

    await this.enforceAttachmentLinksRead(principal, attachmentId, targetTenant);

    return await this.attachmentLinkRepository.findByAttachment(attachmentId, principal);
  }

  async getEntityAttachments(
    entityType: string,
    entityId: UUID,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<Array<{ attachment: Attachment; link: AttachmentLink }>> {
    const targetTenant = tenantId ?? principal.tenantId;

    await this.enforceEntityAttachmentsRead(principal, entityType, entityId, targetTenant);

    const links = await this.attachmentLinkRepository.findByEntity(
      entityType,
      entityId,
      targetTenant,
      principal,
    );

    const results = await Promise.all(
      links.map(async link => {
        const attachment = await this.attachmentRepository.findById(link.attachmentId, principal);
        return { attachment: attachment!, link };
      }),
    );

    return results.filter(result => result.attachment !== null);
  }

  async removeAttachmentLink(
    attachmentId: UUID,
    linkId: UUID,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;

    const link = await this.attachmentLinkRepository.findById(linkId, principal);
    if (!link || link.attachmentId.attributes.value !== attachmentId.attributes.value) {
      throw new NotFoundError(`AttachmentLink with id ${linkId.attributes.value} not found`);
    }

    await this.enforceAttachmentLinkDelete(principal, link.entityType, link.entityId, targetTenant);

    await this.attachmentLinkRepository.softDelete(linkId, principal);
  }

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
    await this.authorizationService.enforceOrThrow(principal, 'attachment-link:create', resource);
  }

  private async enforceEntityAttachmentsRead(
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
    await this.authorizationService.enforceOrThrow(principal, 'attachment-link:read', resource);
  }

  private async enforceAttachmentLinksRead(
    principal: Principal,
    attachmentId: UUID,
    tenantId: UUID,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'attachment-link',
      id: attachmentId.attributes.value,
      tenant: tenantId,
      service: SERVICE_NAME,
    };
    await this.authorizationService.enforceOrThrow(principal, 'attachment-link:read', resource);
  }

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
    await this.authorizationService.enforceOrThrow(principal, 'attachment-link:delete', resource);
  }
}
