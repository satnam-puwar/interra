import type { IUrlGenerator } from '@domain/interfaces/url-generator.interface';
import {
  attachmentLinkResponseSchema,
  mapAttachmentLinkToAttachmentLinkResponseDTO,
} from '@features/schemas';
import type { Resource } from '@intterra/authz';
import {
  createEntitySchema,
  describeResource,
  errorResponseSchemas,
  tenantHeaderSchema,
  tenantResolutionMiddleware,
} from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Type } from '@sinclair/typebox';
import type { Attachment } from '@src/domain/entities';
import { SERVICE_NAME } from '@src/service-name';
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import type { IGetEntityAttachmentUseCase } from './get-entity-attachments.use-case';

const entityParamsSchema = Type.Object({
  entityType: Type.String({ minLength: 1 }),
  entityId: Type.String({ format: 'uuid' }),
});

const entityQuerySchema = Type.Object({
  generateLinks: Type.Optional(Type.Boolean({ default: false })),
  expiresIn: Type.Optional(Type.Integer({ minimum: 60, maximum: 86400, default: 3600 })),
  contentDisposition: Type.Optional(
    Type.Union([Type.Literal('inline'), Type.Literal('attachment')], { default: 'attachment' }),
  ),
});

const entityAttachmentAttributes = Type.Object({
  tenantId: Type.String({ format: 'uuid' }),
  fileName: Type.String(),
  fileDescription: Type.Optional(Type.String()),
  fileSize: Type.Number(),
  fileHash: Type.String(),
  contentType: Type.String(),
  version: Type.Number(),
  downloadUrl: Type.Optional(Type.String({ format: 'uri' })),
  expiresAt: Type.Optional(Type.String({ format: 'date-time' })),
});

const entityDownloadResponseSchema = createEntitySchema(entityAttachmentAttributes);

const entityAttachmentsResponseSchema = Type.Object({
  attachments: Type.Array(
    Type.Object({
      attachment: entityDownloadResponseSchema,
      links: Type.Array(attachmentLinkResponseSchema),
    }),
  ),
});

interface AttachmentDownloadResponseDTO {
  id: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  attributes: {
    tenantId: string;
    fileName: string;
    fileDescription?: string | undefined;
    fileSize: number;
    fileHash: string;
    contentType: string;
    version: number;
    downloadUrl?: string | undefined;
    expiresAt?: string | undefined;
  };
}

function mapAttachmentToAttachmentDownloadResponseDTO(
  attachment: Attachment,
  downloadUrl?: string,
  expiresAt?: Date,
): AttachmentDownloadResponseDTO {
  return {
    id: attachment.id.attributes.value,
    createdAt: attachment.createdAt.toISOString(),
    createdBy: attachment.createdBy.attributes.value,
    updatedAt: attachment.updatedAt.toISOString(),
    updatedBy: attachment.updatedBy.attributes.value,
    attributes: {
      tenantId: attachment.attributes.tenantId.attributes.value,
      fileName: attachment.attributes.fileName,
      fileDescription: attachment.attributes.fileDescription ?? undefined,
      fileSize: attachment.attributes.fileSize,
      fileHash: attachment.attributes.fileHash,
      contentType: attachment.attributes.contentType,
      version: attachment.attributes.version,
      downloadUrl,
      expiresAt: expiresAt?.toISOString(),
    },
  };
}

export interface GetEntityAttachmentsRouteOptions {
  getEntityAttachments: IGetEntityAttachmentUseCase;
  urlGenerator: IUrlGenerator;
}

export const getEntityAttachmentsRoute: FastifyPluginCallback<GetEntityAttachmentsRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  fastify.route<{
    Params: typeof entityParamsSchema.static;
    Querystring: typeof entityQuerySchema.static;
  }>({
    method: 'GET',
    url: '/:entityType/:entityId/attachments',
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
      const { getEntityAttachments, urlGenerator } = opts;

      const results = await getEntityAttachments.execute({
        data: { entityType, entityId: new UUID(entityId) },
        context: { principal, tenantId: resolvedTenantId },
      });

      const attachmentLinks = new Map<string, { downloadUrl: string; expiresAt: Date }>();
      if (generateLinks === true) {
        // Generate download URLs for the attachments in parallel
        const generatePromises = results.map(async result => {
          const link = await urlGenerator.generateAttachmentDownloadUrl(
            result.attachment.id,
            expiresIn ?? 3600,
            contentDisposition ?? 'attachment',
            principal,
            resolvedTenantId,
          );

          return { id: result.attachment.id.attributes.value, link };
        });

        // Await all promises and populate the map with downloadUrl and expiresAt
        const generated = await Promise.all(generatePromises);
        for (const { id, link } of generated) {
          attachmentLinks.set(id, {
            downloadUrl: link.downloadUrl,
            expiresAt: link.expiresAt,
          });
        }
      }

      return {
        attachments: results.map(result => ({
          attachment: mapAttachmentToAttachmentDownloadResponseDTO(
            result.attachment,
            attachmentLinks.get(result.attachment.id.attributes.value)?.downloadUrl,
            attachmentLinks.get(result.attachment.id.attributes.value)?.expiresAt,
          ),
          links: result.links.map(link => mapAttachmentLinkToAttachmentLinkResponseDTO(link)),
        })),
      };
    },
  });

  done();
};
