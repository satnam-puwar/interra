import { Type } from '@sinclair/typebox';
import { attachmentWithLinksSchema } from './attachment-link.schema';

export const entityParamsSchema = Type.Object({
  entityType: Type.String({ minLength: 1 }),
  entityId: Type.String({ format: 'uuid' }),
});

export const entityAttachmentsResponseSchema = Type.Object({
  attachments: Type.Array(attachmentWithLinksSchema),
});
