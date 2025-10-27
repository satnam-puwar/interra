import type { IAttachmentLinkService, IAttachmentService } from '@domain/interfaces';
import type { Resource } from '@intterra/authz';
import {
  describeResource,
  errorResponseSchemas,
  tenantHeaderSchema,
  tenantResolutionMiddleware,
} from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { mapLinkToResponse } from '../schemas/attachment-link.schema';
import {
  entityAttachmentsResponseSchema,
  entityParamsSchema,
  entityQuerySchema,
} from '../schemas/entity.schema';

export function entityRoutes(
  fastify: FastifyInstance,
  attachmentService: IAttachmentService,
  attachmentLinkService: IAttachmentLinkService,
): void {
  /**
   * Register entity attachment routes (GET /entities/:entityType/:entityId/attachments)
   */
  fastify.route<{
    Params: typeof entityParamsSchema.static;
    Querystring: typeof entityQuerySchema.static;
  }>({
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
      querystring: entityQuerySchema,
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
      const { generateLinks, contentDisposition, expiresIn } = req.query;

      const results = await attachmentLinkService.getEntityAttachments(
        entityType,
        new UUID(entityId),
        principal,
        resolvedTenantId,
      );

      const attachmentLinks = new Map<string, { downloadUrl: string; expiresAt: Date }>();
      if (generateLinks === true) {
        // Generate download URLs for the attachments
        for (const result of results) {
          const link = await attachmentService.generateDownloadUrl(
            result.attachment.id,
            expiresIn ?? 3600,
            contentDisposition ?? 'attachment',
            principal,
            resolvedTenantId,
          );

          attachmentLinks.set(result.attachment.id.attributes.value, {
            downloadUrl: link.downloadUrl,
            expiresAt: link.expiresAt,
          });
        }
      }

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
            downloadUrl: attachmentLinks.get(result.attachment.id.attributes.value)?.downloadUrl,
            expiresAt: attachmentLinks.get(result.attachment.id.attributes.value)?.expiresAt,
          },
          links: result.links.map(link => mapLinkToResponse(link)),
        })),
      };
    },
  });
}
