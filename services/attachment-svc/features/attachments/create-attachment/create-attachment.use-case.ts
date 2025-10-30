import type {
  Attachment,
  AttachmentLink,
  CreateAttachmentRequest as CreateAttachmentEntityRequest,
} from '@domain/entities';
import type { IAttachmentLinkRepository, IAttachmentRepository } from '@domain/repositories/';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { IUseCase, UseCaseRequest } from '@intterra/shared-domain/use-case';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IFileValidationService, IStorageClient } from '@src/domain/interfaces';
import { SERVICE_NAME } from '@src/service-name';

export type CreateAttachmentRequest = UseCaseRequest<{
  fileName: string;
  fileDescription?: string | null | undefined;
  fileBuffer: Buffer;
  contentType: string;
  createdBy: UUID;
  entityType?: string | null | undefined;
  entityId?: UUID | null | undefined;
  linkMetadata?: Record<string, unknown> | null | undefined;
}>;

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
    const {
      context: { principal, tenantId },
      data: { fileBuffer, fileName, contentType, entityType, entityId, linkMetadata },
    } = request;

    // Enforce authorization
    await this.enforceAttachmentCreate(principal, tenantId);

    // Validate file
    await this.fileValidationService.validateFile({
      buffer: fileBuffer,
      filename: fileName,
      mimetype: contentType,
      size: fileBuffer.length,
      tenantId,
    });

    // Calculate file hash
    const fileHash = await this.storageClient.calculateSHA256(fileBuffer);

    // Check for existing file by hash
    let attachment = await this.attachmentRepository.findByHash(fileHash, tenantId);

    if (!attachment) {
      // Generate attachment ID
      const attachmentId = new UUID();

      // Upload to storage
      const uploadResult = await this.storageClient.uploadFile(
        tenantId,
        attachmentId,
        fileName,
        fileBuffer,
        contentType,
      );

      // Create attachment record with storage URI and hash
      const attachmentRequest: CreateAttachmentEntityRequest = {
        ...request.data,
        tenantId,
        storageUri: uploadResult.storageUri,
        fileHash,
      };

      attachment = await this.attachmentRepository.create(attachmentRequest);
    }

    // Create entity link if requested
    let link: AttachmentLink | undefined;
    if (entityType != null && entityId != null) {
      await this.enforceAttachmentLinkCreate(principal, entityType, entityId, tenantId);

      link = await this.attachmentLinkRepository.create({
        tenantId,
        attachmentId: attachment.id,
        entityType,
        entityId,
        metadata: linkMetadata,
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
