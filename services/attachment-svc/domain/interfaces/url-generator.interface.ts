import type { Attachment } from '@domain/entities';
import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface GenerateAttachmentDownloadUrlResponse {
  downloadUrl: string;
  expiresAt: Date;
  attachment: Attachment;
}

export interface IUrlGenerator {
  generateAttachmentDownloadUrl(
    id: UUID,
    expiresInSeconds: number,
    contentDisposition: 'inline' | 'attachment',
    principal: Principal,
    tenantId?: UUID,
  ): Promise<GenerateAttachmentDownloadUrlResponse>;
}
