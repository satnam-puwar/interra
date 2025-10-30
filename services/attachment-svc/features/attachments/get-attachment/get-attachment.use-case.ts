import type { Attachment } from '@domain/entities/';
import type { IAttachmentRepository } from '@domain/repositories';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { IUseCase, UseCaseRequest } from '@intterra/shared-domain/use-case';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export type GetAttachmentRequest = UseCaseRequest<{
  id: UUID;
}>;

export type GetAttachmentResponse = Attachment | null;

export type IGetAttachmentUseCase = IUseCase<GetAttachmentRequest, GetAttachmentResponse>;

export class GetAttachmentUseCase implements IGetAttachmentUseCase {
  constructor(
    private readonly attachmentRepository: IAttachmentRepository,
    private readonly authorizationService: IAuthorizationService,
  ) {}

  async execute(request: GetAttachmentRequest): Promise<GetAttachmentResponse> {
    const {
      data: { id },
      context: { principal, tenantId },
    } = request;
    await this.enforceAttachmentRead(principal, id, tenantId);

    return await this.attachmentRepository.findById(id, tenantId);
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
