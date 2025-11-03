import type { Attachment } from '@domain/entities/';
import type { IAttachmentRepository } from '@domain/repositories';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { Ctx, Handler, KeyedUseCase } from '@intterra/shared-domain/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'attachment.get' as const;

export type Request = {
  id: UUID;
};

export type Response = Attachment | null;

export type Deps = {
  attachmentRepository: IAttachmentRepository;
  authorizationService: IAuthorizationService;
};

export class GetAttachment implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;
  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { id } = request;
    const { attachmentRepository, authorizationService } = this.deps;

    await GetAttachment.enforceAttachmentRead(
      principal,
      id,
      resolvedTenantId,
      authorizationService,
    );

    return await attachmentRepository.findById(id, resolvedTenantId);
  };

  private static async enforceAttachmentRead(
    principal: Principal,
    attachmentId: UUID,
    tenantId: UUID,
    authorizationService: IAuthorizationService,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'attachment',
      id: attachmentId?.attributes.value,
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `/tenant/${tenantId.attributes.value}/attachments/${attachmentId?.attributes.value}`,
    };
    await authorizationService.enforceOrThrow(principal, 'attachment:read', resource);
  }
}

export const makeGetAttachment = (deps: Deps): GetAttachment => new GetAttachment(deps);
