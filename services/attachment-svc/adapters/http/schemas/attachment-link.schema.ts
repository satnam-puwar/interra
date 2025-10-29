import type { AttachmentLink } from '@src/domain/entities';
import { Type } from '@sinclair/typebox';
import { attachmentResponseSchema, attachmentLinkResponseSchema } from './shared.schema';

// Request schemas
export const attachmentLinkParamsSchema = Type.Object({
  attachmentId: Type.String({ format: 'uuid' }),
  linkId: Type.String({ format: 'uuid' }),
});

export const createLinkSchema = Type.Object({
  entityType: Type.String({ minLength: 1, maxLength: 100 }),
  entityId: Type.String({ format: 'uuid' }),
  metadata: Type.Optional(Type.Any()),
});

// Response schemas
export const attachmentWithLinksSchema = Type.Object({
  attachment: Type.Object(attachmentResponseSchema),
  links: Type.Array(attachmentLinkResponseSchema),
});

export interface AttachmentLinkDTO {
  id: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  attributes: {
    tenantId: string;
    attachmentId: string;
    entityType: string;
    entityId: string;
    metadata?: Record<string, unknown> | null | undefined;
  };
}

export function mapAttachmentLinkToDTO(link: AttachmentLink): AttachmentLinkDTO {
  return {
    id: link.id.attributes.value,
    createdAt: link.createdAt.toISOString(),
    createdBy: link.createdBy.attributes.value,
    updatedAt: link.updatedAt.toISOString(),
    updatedBy: link.updatedBy.attributes.value,
    attributes: {
      tenantId: link.attributes.tenantId.attributes.value,
      attachmentId: link.attributes.attachmentId.attributes.value,
      entityType: link.attributes.entityType,
      entityId: link.attributes.entityId.attributes.value,
      metadata: link.attributes.metadata,
    },
  };
}
