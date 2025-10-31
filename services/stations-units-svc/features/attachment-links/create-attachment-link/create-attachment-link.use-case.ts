import type { AttachmentLink } from '@domain/entities';
import type { IAttachmentLinkRepository, IAttachmentRepository } from '@domain/repositories';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz/';
import { NotFoundError } from '@intterra/errors';
import type { UseCaseRequest, IUseCase } from '@intterra/shared-domain/use-case';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export type CreateAttachmentLinkRequest = UseCaseRequest<{
  attachmentId: UUID;
  entityType: string;
  entityId: UUID;
  metadata: Record<string, unknown> | undefined;
}>;

export type ICreateAttachmentLinkUseCase = IUseCase<CreateAttachmentLinkRequest, AttachmentLink>;

export class CreateAttachmentLinkUseCase implements ICreateAttachmentLinkUseCase {
  constructor(
    private readonly attachmentRepository: IAttachmentRepository,
    private readonly attachmentLinkRepository: IAttachmentLinkRepository,
    private readonly authorizationService: IAuthorizationService,
  ) {}

  async execute(request: CreateAttachmentLinkRequest): Promise<AttachmentLink> {
    const {
      context: { principal, tenantId },
      data: { attachmentId, entityType, entityId, metadata },
    } = request;

    await this.enforceAttachmentLinkCreate(principal, entityType, entityId, tenantId);

    // Verify attachment exists and is accessible
    const attachment = await this.attachmentRepository.findById(attachmentId, tenantId);

    if (!attachment) {
      throw new NotFoundError(`Attachment with id ${attachmentId.attributes.value} not found`);
    }

    return await this.attachmentLinkRepository.create({
      tenantId,
      attachmentId,
      entityType,
      entityId,
      metadata,
      createdBy: principal.userId,
    });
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
}
