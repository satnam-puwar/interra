import { attachmentIdParamsSchema } from '@features/schemas';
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
import { attachmentAttributes } from '@src/features/schemas/shared.schema';
import { SERVICE_NAME } from '@src/service-name';
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import type { IGenerateDownloadUrlUseCase } from '../generate-download-url/generate-download-url.use-case';

// Request schemas
const attachmentDownloadQuerySchema = Type.Object({
  expiresIn: Type.Optional(Type.Integer({ minimum: 60, maximum: 86400, default: 3600 })),
  contentDisposition: Type.Optional(
    Type.Union([Type.Literal('inline'), Type.Literal('attachment')], { default: 'attachment' }),
  ),
});

// Response schemas
const downloadAttributes = Type.Object({
  downloadUrl: Type.String({ format: 'uri' }),
  expiresAt: Type.String({ format: 'date-time' }),
});

const attachmentDownloadAttributes = Type.Intersect([attachmentAttributes, downloadAttributes]);

const attachmentDownloadResponseSchema = Type.Object({
  attachment: createEntitySchema(attachmentDownloadAttributes),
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

export interface GetAttachmentDownloadRouteOptions {
  generateDownloadUrl: IGenerateDownloadUrlUseCase;
}

export const getAttachmentDownloadRoute: FastifyPluginCallback<
  GetAttachmentDownloadRouteOptions
> = (fastify, opts, done) => {
  const { generateDownloadUrl } = opts;
  fastify.route<{
    Params: typeof attachmentIdParamsSchema.static;
    Querystring: typeof attachmentDownloadQuerySchema.static;
  }>({
    method: 'GET',
    url: '/:attachmentId/download',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Attachments'],
      summary: 'Get file download URL',
      description: 'Generate a temporary download URL for an attachment',
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      params: attachmentIdParamsSchema,
      querystring: attachmentDownloadQuerySchema,
      response: {
        200: attachmentDownloadResponseSchema,
        401: errorResponseSchemas[401],
        403: errorResponseSchemas[403],
        404: errorResponseSchemas[404],
      },
    },
    config: {
      auth: {
        requires: [
          {
            action: 'attachment:read',
            resource: (req: FastifyRequest): Resource => {
              return describeResource(req, 'attachment', SERVICE_NAME);
            },
          },
        ],
      },
    },
    handler: async (req, _reply) => {
      const { attachmentId } = req.params;
      const { expiresIn, contentDisposition } = req.query;
      const { principal, resolvedTenantId } = req;

      const result = await generateDownloadUrl.execute({
        id: new UUID(attachmentId),
        expiresInSeconds: expiresIn ?? 3600,
        contentDisposition: contentDisposition ?? 'attachment',
        principal,
        tenantId: resolvedTenantId,
      });

      return {
        attachment: mapAttachmentToAttachmentDownloadResponseDTO(
          result.attachment,
          result.downloadUrl,
          result.expiresAt,
        ),
      };
    },
  });

  done();
};
