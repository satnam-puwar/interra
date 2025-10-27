import type { IAttachmentLinkService } from '@domain/interfaces';
import type { Resource } from '@intterra/authz';
import {
  describeResource,
  errorResponseSchemas,
  tenantHeaderSchema,
  tenantResolutionMiddleware,
} from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Type } from '@sinclair/typebox';
import { SERVICE_NAME } from '@src/service-name';
import type { FastifyInstance, FastifyRequest } from 'fastify';

const entityParamsSchema = Type.Object({
  entityType: Type.String({ minLength: 1 }),
  entityId: Type.String({ format: 'uuid' }),
});

// Response schemas
const linkResponseSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  tenantId: Type.String({ format: 'uuid' }),
  attachmentId: Type.String({ format: 'uuid' }),
  entityType: Type.String(),
  entityId: Type.String({ format: 'uuid' }),
  metadata: Type.Optional(Type.Any()),
  createdAt: Type.String({ format: 'date-time' }),
  createdBy: Type.String({ format: 'uuid' }),
});

const attachmentWithLinksSchema = Type.Object({
  attachment: Type.Object({
    id: Type.String({ format: 'uuid' }),
    tenantId: Type.String({ format: 'uuid' }),
    fileName: Type.String(),
    fileDescription: Type.Union([Type.String(), Type.Null()]),
    fileSize: Type.Number(),
    fileHash: Type.String(),
    contentType: Type.String(),
    createdAt: Type.String({ format: 'date-time' }),
    createdBy: Type.String({ format: 'uuid' }),
    modifiedAt: Type.String({ format: 'date-time' }),
    modifiedBy: Type.String({ format: 'uuid' }),
    version: Type.Number(),
    deleted: Type.Boolean(),
  }),
  links: Type.Array(linkResponseSchema),
});

const entityAttachmentsResponseSchema = Type.Object({
  attachments: Type.Array(attachmentWithLinksSchema),
});

export function entityRoutes(
  fastify: FastifyInstance,
  attachmentLinkService: IAttachmentLinkService,
): void {
  /**
   * Register entity attachment routes (GET /entities/:entityType/:entityId/attachments)
   */
  fastify.route<{ Params: typeof entityParamsSchema.static }>({
    method: 'GET',
    url: '/entities/:entityType/:entityId/attachments',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Attachment Links'],
      summary: 'Get entity attachments',
      description: 'Retrieve all attachments linked to a specific entity',
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      params: entityParamsSchema,
      response: {
        200: entityAttachmentsResponseSchema,
        401: errorResponseSchemas[401],
        403: errorResponseSchemas[403],
      },
    },
    config: {
      auth: {
        requires: [
          {
            action: 'attachment-link:read',
            resource: (req: FastifyRequest): Resource => {
              return describeResource(req, 'attachment-link', SERVICE_NAME);
            },
          },
        ],
      },
    },
    handler: async req => {
      const { principal, resolvedTenantId } = req;
      const { entityType, entityId } = req.params;

      const results = await attachmentLinkService.getEntityAttachments(
        entityType,
        new UUID(entityId),
        principal,
        resolvedTenantId,
      );

      return {
        attachments: results.map(result => ({
          attachment: {
            id: result.attachment.id.attributes.value,
            tenantId: result.attachment.tenantId.attributes.value,
            fileName: result.attachment.fileName,
            fileDescription: result.attachment.fileDescription ?? null,
            fileSize: result.attachment.fileSize,
            fileHash: result.attachment.fileHash,
            contentType: result.attachment.contentType,
            createdAt: result.attachment.createdAt.toISOString(),
            createdBy: result.attachment.createdBy.attributes.value,
            modifiedAt: result.attachment.modifiedAt.toISOString(),
            modifiedBy: result.attachment.modifiedBy.attributes.value,
            version: result.attachment.version,
            deleted: result.attachment.deleted,
          },
          links: result.links.map(link => ({
            id: link.id.attributes.value,
            tenantId: link.tenantId.attributes.value,
            attachmentId: link.attachmentId.attributes.value,
            entityType: link.entityType,
            entityId: link.entityId.attributes.value,
            metadata: link.metadata,
            createdAt: link.createdAt.toISOString(),
            createdBy: link.createdBy.attributes.value,
          })),
        })),
      };
    },
  });
}
