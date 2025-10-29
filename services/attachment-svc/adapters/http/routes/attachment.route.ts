import {
  attachmentDownloadQuerySchema,
  attachmentDownloadResponseSchema,
  attachmentIdParamsSchema,
  attachmentResponseSchema,
  attachmentSearchResponseSchema,
  attachmentUploadFormSchema,
  attachmentUploadResponseSchema,
  mapAttachmentToAttachmentDownloadResponseDTO,
  mapAttachmentLinkToDTO,
  mapAttachmentToDTO,
  searchQuerySchema,
} from '@adapters/http/schemas/';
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
      body: attachmentUploadFormSchema,
      response: {
        201: attachmentUploadResponseSchema,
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
        attachment: mapAttachmentToDTO(result.attachment),
        link: result.link ? mapAttachmentLinkToDTO(result.link) : undefined,
      });
    },
  });

  // GET /attachments/:attachmentId - Get attachment metadata
  fastify.route<{ Params: typeof attachmentIdParamsSchema.static }>({
    method: 'GET',
    url: '/attachments/:attachmentId',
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
      const { attachmentId } = req.params;

      const attachment = await attachmentService.getAttachment(
        new UUID(attachmentId),
        principal,
        resolvedTenantId,
      );

      if (!attachment) {
        throw new NotFoundError(`Attachment not found for attachmentId: ${attachmentId}`);
      }

      return mapAttachmentToDTO(attachment);
    },
  });

  // GET /attachments/:attachmentId/download - Get download URL
  fastify.route<{
    Params: typeof attachmentIdParamsSchema.static;
    Querystring: typeof attachmentDownloadQuerySchema.static;
  }>({
    method: 'GET',
    url: '/attachments/:attachmentId/download',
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

      const result = await attachmentService.generateDownloadUrl(
        new UUID(attachmentId),
        expiresIn ?? 3600,
        contentDisposition ?? 'attachment',
        principal,
        resolvedTenantId,
      );

      return {
        attachment: mapAttachmentToAttachmentDownloadResponseDTO(
          result.attachment,
          result.downloadUrl,
          result.expiresAt,
        ),
      };
    },
  });

  // DELETE /attachments/:attachmentId - Delete attachment
  fastify.route<{ Params: typeof attachmentIdParamsSchema.static }>({
    method: 'DELETE',
    url: '/attachments/:attachmentId',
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
      const { attachmentId } = req.params;

      await attachmentService.deleteAttachment(new UUID(attachmentId), principal, resolvedTenantId);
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
        200: attachmentSearchResponseSchema,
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
        data: result.data.map(attachment => mapAttachmentToDTO(attachment)),
        pagination: {
          limit: result.pagination.limit,
          hasMore: result.pagination.hasMore,
          nextCursor: result.pagination.nextCursor,
        },
      };
    },
  });
}
