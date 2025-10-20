import type { Principal } from '@intterra/authz';
import type { IAuthorizationService } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import type { IAttachmentLinkService } from '../../domain/interfaces';
import type { IAttachmentRepository } from '../../domain/repositories/attachment.repo.interface';
import type { IAttachmentLinkRepository } from '../../domain/repositories/attachment-link.repo.interface';
import type { Attachment } from '../../domain/entities/attachment.entity';
import type { AttachmentLink } from '../../domain/entities/attachment-link.entity';
import type { Resource } from '@intterra/authz';
import { SERVICE_NAME } from '../../service-name';

export class AttachmentLinkService implements IAttachmentLinkService {
  constructor(
    private attachmentRepository: IAttachmentRepository,
    private attachmentLinkRepository: IAttachmentLinkRepository,
    private authorizationService: IAuthorizationService,
  ) {}

  async createAttachmentLink(
    attachmentId: string,
    entityType: string,
    entityId: string,
    metadata: Record<string, unknown> | undefined,
    principal: Principal,
    tenantId?: string,
  ): Promise<AttachmentLink> {
    const targetTenant = tenantId || principal.tenantId.value;

    await this.enforceAttachmentLinkCreate(principal, entityType, entityId, targetTenant);

    // Verify attachment exists and is accessible
    const attachment = await this.attachmentRepository.findById(attachmentId, principal);
    if (!attachment) {
      throw new NotFoundError('Attachment', attachmentId);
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

  async getEntityAttachments(
    entityType: string,
    entityId: string,
    principal: Principal,
    tenantId?: string,
  ): Promise<Array<{ attachment: Attachment; link: AttachmentLink }>> {
    const targetTenant = tenantId || principal.tenantId.value;

    await this.enforceEntityAttachmentsRead(principal, entityType, entityId, targetTenant);

    const links = await this.attachmentLinkRepository.findByEntity(
      entityType,
      entityId,
      targetTenant,
      principal,
    );

    const results = await Promise.all(
      links.map(async (link) => {
        const attachment = await this.attachmentRepository.findById(link.attachmentId, principal);
        return { attachment: attachment!, link };
      }),
    );

    return results.filter((result) => result.attachment !== null);
  }

  async removeAttachmentLink(
    attachmentId: string,
    linkId: string,
    principal: Principal,
    tenantId?: string,
  ): Promise<void> {
    const targetTenant = tenantId || principal.tenantId.value;

    const link = await this.attachmentLinkRepository.findById(linkId, principal);
    if (!link || link.attachmentId !== attachmentId) {
      throw new NotFoundError('AttachmentLink', linkId);
    }

    await this.enforceAttachmentLinkDelete(principal, link.entityType, link.entityId, targetTenant);

    await this.attachmentLinkRepository.softDelete(linkId, principal);
  }

  private async enforceAttachmentLinkCreate(
    principal: Principal,
    entityType: string,
    entityId: string,
    tenantId: string,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'attachment-link',
      id: `${entityType}:${entityId}`,
      tenant: tenantId,
      service: SERVICE_NAME,
    };
    await this.authorizationService.enforceOrThrow(principal, 'attachment-link:create', resource);
  }

  private async enforceEntityAttachmentsRead(
    principal: Principal,
    entityType: string,
    entityId: string,
    tenantId: string,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'attachment-link',
      id: `${entityType}:${entityId}`,
      tenant: tenantId,
      service: SERVICE_NAME,
    };
    await this.authorizationService.enforceOrThrow(principal, 'attachment-link:read', resource);
  }

  private async enforceAttachmentLinkDelete(
    principal: Principal,
    entityType: string,
    entityId: string,
    tenantId: string,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'attachment-link',
      id: `${entityType}:${entityId}`,
      tenant: tenantId,
      service: SERVICE_NAME,
    };
    await this.authorizationService.enforceOrThrow(principal, 'attachment-link:delete', resource);
  }
}
