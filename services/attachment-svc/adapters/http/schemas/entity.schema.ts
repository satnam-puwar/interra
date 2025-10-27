import { Type } from '@sinclair/typebox';
import { linkResponseSchema } from './attachment-link.schema';
import { attachmentResponseSchema } from './attachment.schema';

export const entityParamsSchema = Type.Object({
  entityType: Type.String({ minLength: 1 }),
  entityId: Type.String({ format: 'uuid' }),
});

export const entityQuerySchema = Type.Object({
  generateLinks: Type.Optional(Type.Boolean({ default: false })),
  expiresIn: Type.Optional(Type.Integer({ minimum: 60, maximum: 86400, default: 3600 })),
  contentDisposition: Type.Optional(
    Type.Union([Type.Literal('inline'), Type.Literal('attachment')], { default: 'attachment' }),
  ),
});

export const downloadEntityAttachmentSchema = Type.Object({
  attachment: Type.Intersect([
    attachmentResponseSchema,
    Type.Object({
      downloadUrl: Type.Optional(Type.String({ format: 'uri' })),
      expiresAt: Type.Optional(Type.String({ format: 'date-time' })),
    }),
  ]),
  links: Type.Array(linkResponseSchema),
});

export const entityAttachmentsResponseSchema = Type.Object({
  attachments: Type.Array(downloadEntityAttachmentSchema),
});
