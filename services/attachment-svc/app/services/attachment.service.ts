import type { Principal } from '@intterra/authz';
import type { IAuthorizationService } from '@intterra/authz';
import { NotFoundError, BadValueError } from '@intterra/errors';
import type {
  IAttachmentService,
  IFileValidationService,
} from '../../domain/interfaces';
import type { IAttachmentRepository } from '../../domain/repositories/attachment.repo.interface';
import type { IAttachmentLinkRepository } from '../../domain/repositories/attachment-link.repo.interface';
import type {
  Attachment,
  CreateAttachmentRequest,
  AttachmentSearchCriteria,
} from '../../domain/entities/attachment.entity';
import type { AttachmentLink } from '../../domain/entities/attachment-link.entity';
import type { PaginatedResult } from '../../domain/entities/paginated-result';
import type { AzureBlobStorageClient } from '../../infrastructure/storage/azure-blob-storage';
import type { Resource } from '@intterra/authz';
import { SERVICE_NAME } from '../../service-name';
import crypto from 'crypto';

export class AttachmentService implements IAttachmentService {
  constructor(
    private attachmentRepository: IAttachmentRepository,
    private attachmentLinkRepository: IAttachmentLinkRepository,
    private authorizationService: IAuthorizationService,
    private storageClient: AzureBlobStorageClient,
    private fileValidationService: IFileValidationService,
  ) {}

  async createAttachment(
    request: CreateAttachmentRequest,
    principal: Principal,
    tenantId?: string,
  ): Promise<{ attachment: Attachment; link?: AttachmentLink }> {
    const targetTenant = tenantId || principal.tenantId.value;

    // Enforce authorization
    await this.enforceAttachmentCreate(principal, targetTenant);

    // Validate file
    await this.fileValidationService.validateFile({
      buffer: request.fileBuffer,
      filename: request.fileName,
      mimetype: request.contentType,
      size: request.fileBuffer.length,
      tenantId: targetTenant,
    });

    // Calculate file hash
    const fileHash = await this.storageClient.calculateSHA256(request.fileBuffer);

    // Check for existing file by hash
    const existingAttachment = await this.attachmentRepository.findByHash(
      fileHash,
      targetTenant,
      principal,
    );

    let attachment: Attachment;

    if (existingAttachment) {
      // Reuse existing attachment
      attachment = existingAttachment;
    } else {
      // Generate attachment ID
      const attachmentId = this.generateAttachmentId();

      // Upload to storage
      const uploadResult = await this.storageClient.uploadFile(
        targetTenant,
        attachmentId,
        request.fileName,
        request.fileBuffer,
        request.contentType,
      );

      // Create attachment record with storage URI and hash
      const attachmentRequest: CreateAttachmentRequest & { storageUri: string; fileHash: string } = {
        ...request,
        tenantId: targetTenant,
        storageUri: uploadResult.storageUri,
        fileHash,
      };

      attachment = await this.attachmentRepository.create(attachmentRequest, principal);
    }

    // Create entity link if requested
    let link: AttachmentLink | undefined;
    if (request.entityType && request.entityId) {
      await this.enforceAttachmentLinkCreate(principal, request.entityType, request.entityId, targetTenant);

      link = await this.attachmentLinkRepository.create(
        {
          tenantId: targetTenant,
          attachmentId: attachment.id,
          entityType: request.entityType,
          entityId: request.entityId,
          metadata: request.linkMetadata,
          createdBy: principal.userId,
        },
        principal,
      );
    }

    return { attachment, link };
  }

  async getAttachment(id: string, principal: Principal, tenantId?: string): Promise<Attachment | null> {
    const targetTenant = tenantId || principal.tenantId.value;
    await this.enforceAttachmentRead(principal, id, targetTenant);

    return await this.attachmentRepository.findById(id, principal);
  }

  async generateDownloadUrl(
    id: string,
    expiresInSeconds: number,
    principal: Principal,
    tenantId?: string,
  ): Promise<{ downloadUrl: string; expiresAt: Date; attachment: Attachment }> {
    const targetTenant = tenantId || principal.tenantId.value;
    await this.enforceAttachmentRead(principal, id, targetTenant);

    const attachment = await this.attachmentRepository.findById(id, principal);
    if (!attachment) {
      throw new NotFoundError('Attachment', id);
    }

    const downloadUrl = await this.storageClient.generateDownloadUrl(attachment.storageUri, {
      expiresInSeconds,
      permissions: 'read',
    });

    const expiresAt = new Date();
    expiresAt.setSeconds(expiresAt.getSeconds() + expiresInSeconds);

    return { downloadUrl, expiresAt, attachment };
  }

  async deleteAttachment(id: string, principal: Principal, tenantId?: string): Promise<void> {
    const targetTenant = tenantId || principal.tenantId.value;
    await this.enforceAttachmentDelete(principal, id, targetTenant);

    const attachment = await this.attachmentRepository.findById(id, principal);
    if (!attachment) {
      throw new NotFoundError('Attachment', id);
    }

    // Check for active links
    const activeLinks = await this.attachmentLinkRepository.findByAttachment(id, principal);
    if (activeLinks.length > 0) {
      throw new BadValueError('Cannot delete attachment with active entity links');
    }

    // Soft delete attachment
    await this.attachmentRepository.softDelete(id, principal);

    // Note: Physical file deletion should be done via background job for safety
  }

  async searchAttachments(
    criteria: AttachmentSearchCriteria,
    principal: Principal,
    tenantId?: string,
  ): Promise<PaginatedResult<Attachment>> {
    const targetTenant = tenantId || principal.tenantId.value;
    await this.enforceAttachmentRead(principal, undefined, targetTenant);

    const tenantScopedCriteria = {
      ...criteria,
      tenantId: targetTenant,
    };

    return await this.attachmentRepository.findMany(tenantScopedCriteria, principal);
  }

  private async enforceAttachmentCreate(principal: Principal, tenantId: string): Promise<void> {
    const resource: Resource = {
      kind: 'attachment',
      tenant: tenantId,
      service: SERVICE_NAME,
    };
    await this.authorizationService.enforceOrThrow(principal, 'attachment:create', resource);
  }

  private async enforceAttachmentRead(principal: Principal, attachmentId: string | undefined, tenantId: string): Promise<void> {
    const resource: Resource = {
      kind: 'attachment',
      id: attachmentId,
      tenant: tenantId,
      service: SERVICE_NAME,
    };
    await this.authorizationService.enforceOrThrow(principal, 'attachment:read', resource);
  }

  private async enforceAttachmentDelete(principal: Principal, attachmentId: string, tenantId: string): Promise<void> {
    const resource: Resource = {
      kind: 'attachment',
      id: attachmentId,
      tenant: tenantId,
      service: SERVICE_NAME,
    };
    await this.authorizationService.enforceOrThrow(principal, 'attachment:delete', resource);
  }

  private async enforceAttachmentLinkCreate(principal: Principal, entityType: string, entityId: string, tenantId: string): Promise<void> {
    const resource: Resource = {
      kind: 'attachment-link',
      id: `${entityType}:${entityId}`,
      tenant: tenantId,
      service: SERVICE_NAME,
    };
    await this.authorizationService.enforceOrThrow(principal, 'attachment-link:create', resource);
  }

  private generateAttachmentId(): string {
    return crypto.randomUUID();
  }
}
