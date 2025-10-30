import { attachmentResponseSchema, mapAttachmentToDTO } from '@features/schemas';
import type { Resource } from '@intterra/authz';
import {
  describeResource,
  errorResponseSchemas,
  tenantHeaderSchema,
  tenantResolutionMiddleware,
} from '@intterra/http';
import { Type } from '@sinclair/typebox';
import { SERVICE_NAME } from '@src/service-name';
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import type { ISearchAttachmentsUseCase } from './search-attachments.use-case';

// Request schemas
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

// Response schemas
const attachmentSearchResponseSchema = Type.Object({
  data: Type.Array(attachmentResponseSchema),
  pagination: Type.Object({
    limit: Type.Number(),
    hasMore: Type.Boolean(),
    nextCursor: Type.Optional(Type.String()),
  }),
});

export interface SearchAttachmentsRouteOptions {
  searchAttachments: ISearchAttachmentsUseCase;
}

export const searchAttachmentsRoute: FastifyPluginCallback<SearchAttachmentsRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  const { searchAttachments } = opts;
  fastify.route<{ Querystring: typeof searchQuerySchema.static }>({
    method: 'GET',
    url: '/',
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
      const result = await searchAttachments.execute({
        data: {
          criteria: {
            contentType: contentType,
            fromDate: fromDate != null ? new Date(fromDate) : undefined,
            toDate: toDate != null ? new Date(toDate) : undefined,
            includeDeleted: includeDeleted ?? false,
            limit: limit ?? 100,
            cursor: cursor,
            sortOrder: (sortOrder as 'asc' | 'desc') || 'desc',
          },
        },
        context: {
          principal,
          tenantId: resolvedTenantId,
        },
      });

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

  done();
};
