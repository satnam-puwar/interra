import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import type { IUseCase } from '@intterra/shared-domain/use-case';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Attachment } from '@src/domain/entities';
import type { IStorageClient } from '@src/domain/interfaces';
import type { IAttachmentRepository } from '@src/domain/repositories';
import { SERVICE_NAME } from '@src/service-name';

export interface GenerateDownloadUrlRequest {
  id: UUID;
  expiresInSeconds: number;
  contentDisposition: 'inline' | 'attachment';
  principal: Principal;
  tenantId?: UUID;
}

export interface GenerateDownloadUrlResponse {
  downloadUrl: string;
  expiresAt: Date;
  attachment: Attachment;
}

export type IGenerateDownloadUrlUseCase = IUseCase<
  GenerateDownloadUrlRequest,
  GenerateDownloadUrlResponse
>;

export class GenerateDownloadUrlUseCase implements IGenerateDownloadUrlUseCase {
  constructor(
    private readonly attachmentRepository: IAttachmentRepository,
    private readonly storageClient: IStorageClient,
    private readonly authorizationService: IAuthorizationService,
  ) {}

  async execute(request: GenerateDownloadUrlRequest): Promise<GenerateDownloadUrlResponse> {
    const { id, expiresInSeconds, contentDisposition, principal, tenantId } = request;
    const targetTenant = tenantId ?? principal.tenantId;
    await this.enforceAttachmentRead(principal, id, targetTenant);

    const attachment = await this.attachmentRepository.findById(id, targetTenant);
    if (!attachment) {
      throw new NotFoundError(`Attachment with id ${id.attributes.value} not found`);
    }

    const downloadUrl = await this.storageClient.generateDownloadUrl(
      attachment.attributes.storageUri,
      {
        expiresInSeconds,
        contentDisposition: `${contentDisposition}; filename="${attachment.attributes.fileName}"`,
        contentType: attachment.attributes.contentType,
      },
    );

    const expiresAt = new Date();
    expiresAt.setSeconds(expiresAt.getSeconds() + expiresInSeconds);

    return { downloadUrl, expiresAt, attachment };
  }

  private async enforceAttachmentRead(
    principal: Principal,
    attachmentId: UUID | undefined,
    tenantId: UUID,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'attachment',
      id: attachmentId?.attributes.value,
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `/tenant/${tenantId.attributes.value}/attachments/${attachmentId?.attributes.value}`,
    };
    await this.authorizationService.enforceOrThrow(principal, 'attachment:read', resource);
  }
}
