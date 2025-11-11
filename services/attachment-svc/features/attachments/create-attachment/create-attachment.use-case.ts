import type {
  Attachment,
  AttachmentLink,
  CreateAttachmentRequest as CreateAttachmentEntityRequest,
} from '@domain/entities';
import type { IAttachmentLinkRepository, IAttachmentRepository } from '@domain/repositories/';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { IFileValidationService, IStorageClient } from '@src/domain/interfaces';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'attachment.create' as const;

export type Request = {
  fileName: string;
  fileDescription?: string | null | undefined;
  fileBuffer: Buffer;
  contentType: string;
  createdBy: UUID;
  entityType?: string | null | undefined;
  entityId?: UUID | null | undefined;
  linkMetadata?: Record<string, unknown> | null | undefined;
};

export type Response = {
  attachment: Attachment;
  link?: AttachmentLink;
};

export type Deps = {
  attachmentRepository: IAttachmentRepository;
  attachmentLinkRepository: IAttachmentLinkRepository;
  authorizationService: IAuthorizationService;
  storageClient: IStorageClient;
  fileValidationService: IFileValidationService;
};

type EventLogDetails = {
  attachmentId: string;
  tenantId: string;
  createdBy: string;
  createdAt: string;
  storageUri: string;
  fileName: string;
  fileHash: string;
  link?: {
    entityType: string;
    entityId: string;
    metadata: Record<string, unknown> | null | undefined;
  };
};

export class CreateAttachment implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;
  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId, events } = ctx;
    const { fileBuffer, fileName, contentType, entityType, entityId, linkMetadata } = request;
    const {
      attachmentRepository,
      attachmentLinkRepository,
      authorizationService,
      storageClient,
      fileValidationService,
    } = this.deps;

    // Enforce authorization
    await CreateAttachment.enforceAttachmentCreate(principal, resolvedTenantId, authorizationService);

    // Validate file
    await fileValidationService.validateFile({
      buffer: fileBuffer,
      filename: fileName,
      mimetype: contentType,
      size: fileBuffer.length,
      tenantId: resolvedTenantId,
    });

    // Calculate file hash
    const fileHash = await storageClient.calculateSHA256(fileBuffer);

    // Check for existing file by hash
    let attachment = await attachmentRepository.findByHash(fileHash, resolvedTenantId);

    if (attachment === null) {
      // Generate attachment ID
      const attachmentId = new UUID();

      // Upload to storage
      const uploadResult = await storageClient.uploadFile(
        resolvedTenantId,
        attachmentId,
        fileName,
        fileBuffer,
        contentType,
      );

      // Create attachment record with storage URI and hash
      const attachmentRequest: CreateAttachmentEntityRequest = {
        ...request,
        tenantId: resolvedTenantId,
        storageUri: uploadResult.storageUri,
        fileHash,
      };

      attachment = await attachmentRepository.create(attachmentRequest);
    }

    // Create entity link if requested
    let link: AttachmentLink | undefined;
    if (entityType != null && entityId != null) {
      await CreateAttachment.enforceAttachmentLinkCreate(
        principal,
        entityType,
        entityId,
        resolvedTenantId,
        authorizationService,
      );

      link = await attachmentLinkRepository.create({
        tenantId: resolvedTenantId,
        attachmentId: attachment.id,
        entityType,
        entityId,
        metadata: linkMetadata,
        createdBy: principal.userId,
      });
    }

    // publish the event log
    const eventDetails: EventLogDetails = {
      attachmentId: attachment.id.attributes.value,
      tenantId: resolvedTenantId.attributes.value,
      createdBy: request.createdBy.attributes.value,
      createdAt: attachment.createdAt.toISOString(),
      storageUri: attachment.attributes.storageUri,
      fileName: attachment.attributes.fileName,
      fileHash: attachment.attributes.fileHash,
    };
    if (link) {
      eventDetails.link = {
        entityType: link.attributes.entityType,
        entityId: link.attributes.entityId.attributes.value,
        metadata: link.attributes.metadata,
      };
    }

    // schedule an event to be published by the mediator's middleware
    events.add(key, eventDetails);

    if (link) {
      return { attachment, link };
    }
    return { attachment };
  };

  private static async enforceAttachmentCreate(
    principal: Principal,
    tenantId: UUID,
    authorizationService: IAuthorizationService,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'attachment',
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `/tenant/${tenantId.attributes.value}/attachments/`,
    };
    await authorizationService.enforceOrThrow(principal, 'attachment:create', resource);
  }

  private static async enforceAttachmentLinkCreate(
    principal: Principal,
    entityType: string,
    entityId: UUID,
    tenantId: UUID,
    authorizationService: IAuthorizationService,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'attachment-link',
      id: `${entityType}:${entityId.attributes.value}`,
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `/tenant/${tenantId.attributes.value}/attachment-links`,
    };

    await authorizationService.enforceOrThrow(principal, 'attachment-link:create', resource);
  }
}

export const makeCreateAttachment = (deps: Deps): CreateAttachment => new CreateAttachment(deps);
