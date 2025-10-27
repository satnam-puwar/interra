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
    updatedAt: Type.String({ format: 'date-time' }),
    updatedBy: Type.String({ format: 'uuid' }),
    version: Type.Number(),
    isDeleted: Type.Boolean(),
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
      tags: ['Entities'],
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
            tenantId: result.attachment.attributes.tenantId.attributes.value,
            fileName: result.attachment.attributes.fileName,
            fileDescription: result.attachment.attributes.fileDescription ?? null,
            fileSize: result.attachment.attributes.fileSize,
            fileHash: result.attachment.attributes.fileHash,
            contentType: result.attachment.attributes.contentType,
            createdAt: result.attachment.createdAt.toISOString(),
            createdBy: result.attachment.createdBy.attributes.value,
            updatedAt: result.attachment.updatedAt.toISOString(),
            updatedBy: result.attachment.updatedBy.attributes.value,
            version: result.attachment.attributes.version,
            isDeleted: result.attachment.isDeleted,
          },
          links: result.links.map(link => ({
            id: link.id.attributes.value,
            tenantId: link.attributes.tenantId.attributes.value,
            attachmentId: link.attributes.attachmentId.attributes.value,
            entityType: link.attributes.entityType,
            entityId: link.attributes.entityId.attributes.value,
            metadata: link.attributes.metadata,
            createdAt: link.createdAt.toISOString(),
            createdBy: link.createdBy.attributes.value,
          })),
        })),
      };
    },
  });
}
