import type { IAttachmentService } from '@domain/interfaces';
import type { Resource } from '@intterra/authz';
import { BadValueError, NotFoundError } from '@intterra/errors';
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

// Request schemas
const attachmentIdParamsSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
});

const downloadQuerySchema = Type.Object({
  expiresIn: Type.Optional(Type.Integer({ minimum: 60, maximum: 86400, default: 3600 })),
  contentDisposition: Type.Optional(
    Type.Union([Type.Literal('inline'), Type.Literal('attachment')], { default: 'attachment' }),
  ),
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
  updatedAt: Type.String({ format: 'date-time' }),
  updatedBy: Type.String({ format: 'uuid' }),
  version: Type.Number(),
  isDeleted: Type.Boolean(),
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
  sortOrder: Type.Optional(
    Type.Union([Type.Literal('asc'), Type.Literal('desc')], { default: 'desc' }),
  ),
});

const searchResponseSchema = Type.Object({
  data: Type.Array(attachmentResponseSchema),
  pagination: Type.Object({
    limit: Type.Number(),
    hasMore: Type.Boolean(),
    nextCursor: Type.Optional(Type.String()),
  }),
});

export function attachmentRoutes(
  fastify: FastifyInstance,
  attachmentService: IAttachmentService,
): void {
  // POST /attachments - Upload a new file
  fastify.route({
    method: 'POST',
    url: '/attachments',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Attachments'],
      summary: 'Upload a file attachment',
      description:
        'Upload a file and create an attachment record. Optionally link to an entity. Accepts multipart/form-data with fields: file (required), fileName (required), fileDescription (optional), entityType (optional), entityId (optional), linkMetadata (optional JSON string).',
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      consumes: ['multipart/form-data'],
      body: {
        type: 'object',
        required: ['file', 'fileName'],
        properties: {
          file: {
            type: 'string',
            format: 'binary',
            description: 'The file to upload',
          },
          fileName: {
            type: 'string',
            minLength: 1,
            maxLength: 255,
            description: 'Name for the attachment',
          },
          fileDescription: {
            type: 'string',
            maxLength: 1000,
            description: 'Optional description of the file',
          },
          entityType: {
            type: 'string',
            minLength: 1,
            maxLength: 100,
            description: 'Optional entity type to link to (e.g., "incident")',
          },
          entityId: {
            type: 'string',
            format: 'uuid',
            description: 'Optional entity UUID to link to',
          },
          linkMetadata: {
            type: 'string',
            description: 'Optional JSON string containing link metadata',
          },
        },
      },
      response: {
        201: uploadResponseSchema,
        400: errorResponseSchemas[400],
        401: errorResponseSchemas[401],
        403: errorResponseSchemas[403],
      },
    },
    // Skip JSON schema validation for multipart/form-data
    // The body schema above is only for Swagger UI documentation
    validatorCompiler: (): (() => true) => {
      return () => true;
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
    handler: async (req, reply) => {
      const { principal, resolvedTenantId } = req;

      // Handle multipart file upload
      const data = await req.file();
      if (data?.file === undefined || data?.file === null) {
        req.log.warn('No file uploaded in the request');
        throw new BadValueError('No file uploaded');
      }

      const fileBuffer = await data.toBuffer();

      // Extract form fields from multipart data
      // Fields in @fastify/multipart come as Multipart objects with a 'value' property for strings
      const getFieldValue = (fieldName: string): string | undefined => {
        const field = data.fields[fieldName];
        if (!field) return undefined;
        if (Array.isArray(field)) return undefined;
        return 'value' in field ? (field.value as string) : undefined;
      };

      const fileName = getFieldValue('fileName');
      const fileDescription = getFieldValue('fileDescription');
      const entityType = getFieldValue('entityType');
      const entityId = getFieldValue('entityId');
      const linkMetadata = getFieldValue('linkMetadata');

      // Validate required fields
      if (fileName === undefined || fileName === null || fileName === '') {
        req.log.warn('fileName is required but missing in the request');
        throw new BadValueError('fileName is required');
      }

      const result = await attachmentService.createAttachment(
        {
          tenantId: resolvedTenantId,
          fileName,
          fileDescription: fileDescription ?? undefined,
          fileBuffer,
          contentType: data.mimetype,
          createdBy: principal.userId,
          entityType: entityType ?? undefined,
          entityId:
            entityId !== undefined && entityId != null && entityId !== ''
              ? new UUID(entityId)
              : undefined,
          linkMetadata:
            linkMetadata !== undefined && linkMetadata != null && linkMetadata !== ''
              ? JSON.parse(linkMetadata)
              : undefined,
        },
        principal,
      );

      return reply.code(201).send({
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
        link: result.link
          ? {
              id: result.link.id.attributes.value,
              tenantId: result.link.attributes.tenantId.attributes.value,
              attachmentId: result.link.attributes.attachmentId.attributes.value,
              entityType: result.link.attributes.entityType,
              entityId: result.link.attributes.entityId.attributes.value,
              metadata: result.link.attributes.metadata,
              createdAt: result.link.createdAt.toISOString(),
              createdBy: result.link.createdBy.attributes.value,
            }
          : undefined,
      });
    },
  });

  // GET /attachments/:id - Get attachment metadata
  fastify.route<{ Params: typeof attachmentIdParamsSchema.static }>({
    method: 'GET',
    url: '/attachments/:id',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Attachments'],
      summary: 'Get attachment metadata',
      description: 'Retrieve metadata for a specific attachment',
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      params: attachmentIdParamsSchema,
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
    handler: async req => {
      const { principal, resolvedTenantId } = req;
      const { id } = req.params;

      const attachment = await attachmentService.getAttachment(
        new UUID(id),
        principal,
        resolvedTenantId,
      );

      if (!attachment) {
        throw new NotFoundError(`Attachment not found for id: ${id}`);
      }

      return {
        id: attachment.id.attributes.value,
        tenantId: attachment.attributes.tenantId.attributes.value,
        fileName: attachment.attributes.fileName,
        fileDescription: attachment.attributes.fileDescription ?? null,
        fileSize: attachment.attributes.fileSize,
        fileHash: attachment.attributes.fileHash,
        contentType: attachment.attributes.contentType,
        createdAt: attachment.createdAt.toISOString(),
        createdBy: attachment.createdBy.attributes.value,
        updatedAt: attachment.updatedAt.toISOString(),
        updatedBy: attachment.updatedBy.attributes.value,
        version: attachment.attributes.version,
        isDeleted: attachment.isDeleted,
      };
    },
  });

  // GET /attachments/:id/download - Get download URL
  fastify.route<{
    Params: typeof attachmentIdParamsSchema.static;
    Querystring: typeof downloadQuerySchema.static;
  }>({
    method: 'GET',
    url: '/attachments/:id/download',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Attachments'],
      summary: 'Get file download URL',
      description: 'Generate a temporary download URL for an attachment',
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      params: attachmentIdParamsSchema,
      querystring: downloadQuerySchema,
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
    handler: async (req, _reply) => {
      const { id } = req.params;
      const { expiresIn, contentDisposition } = req.query;
      const { principal, resolvedTenantId } = req;

      const result = await attachmentService.generateDownloadUrl(
        new UUID(id),
        expiresIn ?? 3600,
        contentDisposition ?? 'attachment',
        principal,
        resolvedTenantId,
      );

      return {
        downloadUrl: result.downloadUrl,
        expiresAt: result.expiresAt.toISOString(),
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
      };
    },
  });

  // DELETE /attachments/:id - Delete attachment
  fastify.route<{ Params: typeof attachmentIdParamsSchema.static }>({
    method: 'DELETE',
    url: '/attachments/:id',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Attachments'],
      summary: 'Delete attachment',
      description: 'Soft delete an attachment (must have no active links)',
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      params: attachmentIdParamsSchema,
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
    handler: async (req, reply) => {
      const { principal, resolvedTenantId } = req;
      const { id } = req.params;

      await attachmentService.deleteAttachment(new UUID(id), principal, resolvedTenantId);
      return reply.code(204).send();
    },
  });

  // GET /attachments - Search attachments
  fastify.route<{ Querystring: typeof searchQuerySchema.static }>({
    method: 'GET',
    url: '/attachments',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Attachments'],
      summary: 'Search attachments',
      description: 'Search and filter attachments with pagination',
      security: [{ bearerAuth: [] }],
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
    handler: async req => {
      const { contentType, fromDate, toDate, includeDeleted, limit, cursor, sortOrder } = req.query;
      const { principal, resolvedTenantId } = req;
      const result = await attachmentService.searchAttachments(
        {
          tenantId: resolvedTenantId,
          contentType: contentType,
          fromDate: fromDate != null ? new Date(fromDate) : undefined,
          toDate: toDate != null ? new Date(toDate) : undefined,
          includeDeleted: includeDeleted ?? false,
          limit: limit ?? 100,
          cursor: cursor,
          sortOrder: (sortOrder as 'asc' | 'desc') || 'desc',
        },
        principal,
        resolvedTenantId,
      );

      return {
        data: result.data.map(attachment => ({
          id: attachment.id.attributes.value,
          tenantId: attachment.attributes.tenantId.attributes.value,
          fileName: attachment.attributes.fileName,
          fileDescription: attachment.attributes.fileDescription ?? null,
          fileSize: attachment.attributes.fileSize,
          fileHash: attachment.attributes.fileHash,
          contentType: attachment.attributes.contentType,
          createdAt: attachment.createdAt.toISOString(),
          createdBy: attachment.createdBy.attributes.value,
          updatedAt: attachment.updatedAt.toISOString(),
          updatedBy: attachment.updatedBy.attributes.value,
          version: attachment.attributes.version,
          isDeleted: attachment.isDeleted,
        })),
        pagination: {
          limit: result.pagination.limit,
          hasMore: result.pagination.hasMore,
          nextCursor: result.pagination.nextCursor,
        },
      };
    },
  });
}
