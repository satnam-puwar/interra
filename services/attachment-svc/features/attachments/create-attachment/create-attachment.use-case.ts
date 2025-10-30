import type {
  Attachment,
  AttachmentLink,
  CreateAttachmentRequest as CreateAttachmentEntityRequest,
} from '@domain/entities';
import type { IAttachmentLinkRepository, IAttachmentRepository } from '@domain/repositories/';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { IUseCase } from '@intterra/shared-domain/use-case';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IFileValidationService, IStorageClient } from '@src/domain/interfaces';
import { SERVICE_NAME } from '@src/service-name';

export interface CreateAttachmentRequest extends CreateAttachmentEntityRequest {
  principal: Principal;
}

export interface CreateAttachmentResponse {
  attachment: Attachment;
  link?: AttachmentLink;
}

export type ICreateAttachmentUseCase = IUseCase<CreateAttachmentRequest, CreateAttachmentResponse>;

export class CreateAttachmentUseCase implements ICreateAttachmentUseCase {
  constructor(
    private readonly attachmentRepository: IAttachmentRepository,
    private readonly attachmentLinkRepository: IAttachmentLinkRepository,
    private readonly authorizationService: IAuthorizationService,
    private readonly storageClient: IStorageClient,
    private readonly fileValidationService: IFileValidationService,
  ) {}

  async execute(request: CreateAttachmentRequest): Promise<CreateAttachmentResponse> {
    const { principal, tenantId } = request;
    const targetTenant = tenantId ?? principal.tenantId;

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
    let attachment = await this.attachmentRepository.findByHash(fileHash, targetTenant);

    if (!attachment) {
      // Generate attachment ID
      const attachmentId = new UUID();

      // Upload to storage
      const uploadResult = await this.storageClient.uploadFile(
        targetTenant,
        attachmentId,
        request.fileName,
        request.fileBuffer,
        request.contentType,
      );

      // Create attachment record with storage URI and hash
      const attachmentRequest: CreateAttachmentRequest & { storageUri: string; fileHash: string } =
        {
          ...request,
          tenantId: targetTenant,
          storageUri: uploadResult.storageUri,
          fileHash,
        };

      attachment = await this.attachmentRepository.create(attachmentRequest);
    }

    // Create entity link if requested
    let link: AttachmentLink | undefined;
    if (request.entityType != null && request.entityId != null) {
      await this.enforceAttachmentLinkCreate(
        principal,
        request.entityType,
        request.entityId,
        targetTenant,
      );

      link = await this.attachmentLinkRepository.create({
        tenantId: targetTenant,
        attachmentId: attachment.id,
        entityType: request.entityType,
        entityId: request.entityId,
        metadata: request.linkMetadata,
        createdBy: principal.userId,
      });
    }

    if (link) {
      return { attachment, link };
    }
    return { attachment };
  }

  private async enforceAttachmentCreate(principal: Principal, tenantId: UUID): Promise<void> {
    const resource: Resource = {
      kind: 'attachment',
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `/tenant/${tenantId.attributes.value}/attachments/`,
    };
    await this.authorizationService.enforceOrThrow(principal, 'attachment:create', resource);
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
      uri: `/tenant/${tenantId.attributes.value}/attachment-links`,
    };
    await this.authorizationService.enforceOrThrow(principal, 'attachment-link:create', resource);
  }
}
