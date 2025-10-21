import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { Type, type Static } from '@sinclair/typebox';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  describeResource,
  errorResponseSchemas,
  tenantResolutionMiddleware,
  tenantHeaderSchema,
} from '@intterra/http';
import type { Resource } from '@intterra/authz';
import { SERVICE_NAME } from '../../../service-name';
import type { IAttachmentService } from '../../../domain/interfaces';

// Schema for upload request (via multipart)
const uploadAttachmentSchema = Type.Object({
  fileName: Type.String({ minLength: 1, maxLength: 255 }),
  fileDescription: Type.Optional(Type.String({ maxLength: 1000 })),
  entityType: Type.Optional(Type.String({ minLength: 1, maxLength: 100 })),
  entityId: Type.Optional(Type.String({ format: 'uuid' })),
  linkMetadata: Type.Optional(Type.Any()),
});

// Response schemas
const attachmentResponseSchema = Type.Object({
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
});

const uploadResponseSchema = Type.Object({
  attachment: attachmentResponseSchema,
  link: Type.Optional(
    Type.Object({
      id: Type.String({ format: 'uuid' }),
      tenantId: Type.String({ format: 'uuid' }),
      attachmentId: Type.String({ format: 'uuid' }),
      entityType: Type.String(),
      entityId: Type.String({ format: 'uuid' }),
      metadata: Type.Optional(Type.Any()),
      createdAt: Type.String({ format: 'date-time' }),
      createdBy: Type.String({ format: 'uuid' }),
    }),
  ),
});

const downloadUrlResponseSchema = Type.Object({
  downloadUrl: Type.String({ format: 'uri' }),
  expiresAt: Type.String({ format: 'date-time' }),
  attachment: attachmentResponseSchema,
});

const searchQuerySchema = Type.Object({
  contentType: Type.Optional(Type.String()),
  fromDate: Type.Optional(Type.String({ format: 'date-time' })),
  toDate: Type.Optional(Type.String({ format: 'date-time' })),
  includeDeleted: Type.Optional(Type.Boolean({ default: false })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 1000, default: 100 })),
  cursor: Type.Optional(Type.String()),
  sortOrder: Type.Optional(Type.Union([Type.Literal('asc'), Type.Literal('desc')], { default: 'desc' })),
});

const searchResponseSchema = Type.Object({
  data: Type.Array(attachmentResponseSchema),
  pagination: Type.Object({
    limit: Type.Number(),
    hasMore: Type.Boolean(),
    nextCursor: Type.Optional(Type.String()),
  }),
});

export function attachmentRoutes(attachmentService: IAttachmentService): FastifyPluginCallback {
  return (fastify: FastifyInstance, _opts, done) => {
    // POST /attachments - Upload a new file
    fastify.post<{
      Body: Static<typeof uploadAttachmentSchema>;
      Reply: Static<typeof uploadResponseSchema>;
    }>(
      '/',
      {
        preHandler: [tenantResolutionMiddleware],
        schema: {
          tags: ['Attachments'],
          summary: 'Upload a file attachment',
          description: 'Upload a file and create an attachment record. Optionally link to an entity.',
          headers: tenantHeaderSchema,
          body: uploadAttachmentSchema,
          response: {
            201: uploadResponseSchema,
            400: errorResponseSchemas[400],
            401: errorResponseSchemas[401],
            403: errorResponseSchemas[403],
          },
        },
        config: {
          auth: {
            requires: [
              {
                action: 'attachment:create',
                resource: (req: FastifyRequest): Resource => {
                  return describeResource(req, 'attachment', SERVICE_NAME);
                },
              },
            ],
          },
        },
      },
      async (req, reply) => {
        // Handle multipart file upload
        const data = await req.file();
        if (!data) {
          return reply.code(400).send({ error: 'No file uploaded' });
        }

        const fileBuffer = await data.toBuffer();
        const body = data.fields as any;

        const result = await attachmentService.createAttachment(
          {
            tenantId: req.principal.tenantId,
            fileName: (body.fileName?.value as string) || data.filename,
            fileDescription: body.fileDescription?.value as string | undefined,
            fileBuffer,
            contentType: data.mimetype,
            createdBy: req.principal.userId,
            entityType: body.entityType?.value as string | undefined,
            entityId: body.entityId?.value ? new UUID(body.entityId.value as string) : undefined,
            linkMetadata: body.linkMetadata?.value ? JSON.parse(body.linkMetadata.value as string) : undefined,
          },
          req.principal,
        );

        return reply.code(201).send({
          attachment: {
            id: result.attachment.id.attributes.value,
            tenantId: result.attachment.tenantId.attributes.value,
            fileName: result.attachment.fileName,
            fileDescription: result.attachment.fileDescription || null,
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
          link: result.link
            ? {
                id: result.link.id.attributes.value,
                tenantId: result.link.tenantId.attributes.value,
                attachmentId: result.link.attachmentId.attributes.value,
                entityType: result.link.entityType,
                entityId: result.link.entityId.attributes.value,
                metadata: result.link.metadata,
                createdAt: result.link.createdAt.toISOString(),
                createdBy: result.link.createdBy.attributes.value,
              }
            : undefined,
        });
      },
    );

    // GET /attachments/:id - Get attachment metadata
    fastify.get<{
      Params: { id: string };
      Reply: Static<typeof attachmentResponseSchema>;
    }>(
      '/:id',
      {
        preHandler: [tenantResolutionMiddleware],
        schema: {
          tags: ['Attachments'],
          summary: 'Get attachment metadata',
          description: 'Retrieve metadata for a specific attachment',
          headers: tenantHeaderSchema,
          params: Type.Object({ id: Type.String({ format: 'uuid' }) }),
          response: {
            200: attachmentResponseSchema,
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
      },
      async (req, reply) => {
        const attachment = await attachmentService.getAttachment(
          new UUID(req.params.id),
          req.principal,
        );

        if (!attachment) {
          return reply.code(404).send({ error: 'Attachment not found' });
        }

        return {
          id: attachment.id.attributes.value,
          tenantId: attachment.tenantId.attributes.value,
          fileName: attachment.fileName,
          fileDescription: attachment.fileDescription || null,
          fileSize: attachment.fileSize,
          fileHash: attachment.fileHash,
          contentType: attachment.contentType,
          createdAt: attachment.createdAt.toISOString(),
          createdBy: attachment.createdBy.attributes.value,
          modifiedAt: attachment.modifiedAt.toISOString(),
          modifiedBy: attachment.modifiedBy.attributes.value,
          version: attachment.version,
          deleted: attachment.deleted,
        };
      },
    );

    // GET /attachments/:id/download - Get download URL
    fastify.get<{
      Params: { id: string };
      Querystring: { expiresIn?: number };
      Reply: Static<typeof downloadUrlResponseSchema>;
    }>(
      '/:id/download',
      {
        preHandler: [tenantResolutionMiddleware],
        schema: {
          tags: ['Attachments'],
          summary: 'Get file download URL',
          description: 'Generate a temporary download URL for an attachment',
          headers: tenantHeaderSchema,
          params: Type.Object({ id: Type.String({ format: 'uuid' }) }),
          querystring: Type.Object({
            expiresIn: Type.Optional(Type.Integer({ minimum: 60, maximum: 86400, default: 3600 })),
          }),
          response: {
            200: downloadUrlResponseSchema,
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
      },
      async (req, reply) => {
        const expiresIn = req.query.expiresIn || 3600;

        const result = await attachmentService.generateDownloadUrl(
          new UUID(req.params.id),
          expiresIn,
          req.principal,
        );

        return {
          downloadUrl: result.downloadUrl,
          expiresAt: result.expiresAt.toISOString(),
          attachment: {
            id: result.attachment.id.attributes.value,
            tenantId: result.attachment.tenantId.attributes.value,
            fileName: result.attachment.fileName,
            fileDescription: result.attachment.fileDescription || null,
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
        };
      },
    );

    // DELETE /attachments/:id - Delete attachment
    fastify.delete<{
      Params: { id: string };
    }>(
      '/:id',
      {
        preHandler: [tenantResolutionMiddleware],
        schema: {
          tags: ['Attachments'],
          summary: 'Delete attachment',
          description: 'Soft delete an attachment (must have no active links)',
          headers: tenantHeaderSchema,
          params: Type.Object({ id: Type.String({ format: 'uuid' }) }),
          response: {
            204: Type.Null(),
            400: errorResponseSchemas[400],
            401: errorResponseSchemas[401],
            403: errorResponseSchemas[403],
            404: errorResponseSchemas[404],
          },
        },
        config: {
          auth: {
            requires: [
              {
                action: 'attachment:delete',
                resource: (req: FastifyRequest): Resource => {
                  return describeResource(req, 'attachment', SERVICE_NAME);
                },
              },
            ],
          },
        },
      },
      async (req, reply) => {
        await attachmentService.deleteAttachment(new UUID(req.params.id), req.principal);
        return reply.code(204).send();
      },
    );

    // GET /attachments - Search attachments
    fastify.get<{
      Querystring: Static<typeof searchQuerySchema>;
      Reply: Static<typeof searchResponseSchema>;
    }>(
      '/',
      {
        preHandler: [tenantResolutionMiddleware],
        schema: {
          tags: ['Attachments'],
          summary: 'Search attachments',
          description: 'Search and filter attachments with pagination',
          headers: tenantHeaderSchema,
          querystring: searchQuerySchema,
          response: {
            200: searchResponseSchema,
            401: errorResponseSchemas[401],
            403: errorResponseSchemas[403],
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
      },
      async (req) => {
        const result = await attachmentService.searchAttachments(
          {
            tenantId: req.principal.tenantId,
            contentType: req.query.contentType,
            fromDate: req.query.fromDate ? new Date(req.query.fromDate) : undefined,
            toDate: req.query.toDate ? new Date(req.query.toDate) : undefined,
            includeDeleted: req.query.includeDeleted || false,
            limit: req.query.limit || 100,
            cursor: req.query.cursor,
            sortOrder: (req.query.sortOrder as 'asc' | 'desc') || 'desc',
          },
          req.principal,
        );

        return {
          data: result.data.map((attachment) => ({
            id: attachment.id.attributes.value,
            tenantId: attachment.tenantId.attributes.value,
            fileName: attachment.fileName,
            fileDescription: attachment.fileDescription || null,
            fileSize: attachment.fileSize,
            fileHash: attachment.fileHash,
            contentType: attachment.contentType,
            createdAt: attachment.createdAt.toISOString(),
            createdBy: attachment.createdBy.attributes.value,
            modifiedAt: attachment.modifiedAt.toISOString(),
            modifiedBy: attachment.modifiedBy.attributes.value,
            version: attachment.version,
            deleted: attachment.deleted,
          })),
          pagination: {
            limit: result.pagination.limit,
            hasMore: result.pagination.hasMore,
            nextCursor: result.pagination.nextCursor,
          },
        };
      },
    );

    done();
  };
}
