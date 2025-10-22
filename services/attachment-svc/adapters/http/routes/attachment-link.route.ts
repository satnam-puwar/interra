import type { FastifyInstance, FastifyRequest } from 'fastify';
import { Type } from '@sinclair/typebox';
import { UUID } from '@intterra/shared-domain/value-objects';
import {
  describeResource,
  errorResponseSchemas,
  tenantResolutionMiddleware,
  tenantHeaderSchema,
} from '@intterra/http';
import type { Resource } from '@intterra/authz';
import { SERVICE_NAME } from '@src/service-name';
import type { IAttachmentLinkService } from '@domain/interfaces';

// Request schemas
const attachmentIdParamsSchema = Type.Object({
  attachmentId: Type.String({ format: 'uuid' }),
});

const attachmentLinkParamsSchema = Type.Object({
  attachmentId: Type.String({ format: 'uuid' }),
  linkId: Type.String({ format: 'uuid' }),
});

const entityParamsSchema = Type.Object({
  entityType: Type.String({ minLength: 1 }),
  entityId: Type.String({ format: 'uuid' }),
});

const createLinkSchema = Type.Object({
  entityType: Type.String({ minLength: 1, maxLength: 100 }),
  entityId: Type.String({ format: 'uuid' }),
  metadata: Type.Optional(Type.Any()),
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

const attachmentWithLinkSchema = Type.Object({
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
  link: linkResponseSchema,
});

const entityAttachmentsResponseSchema = Type.Object({
  attachments: Type.Array(attachmentWithLinkSchema),
});

export function attachmentLinkRoutes(
  fastify: FastifyInstance,
  attachmentLinkService: IAttachmentLinkService,
): void {
  // GET /attachments/:attachmentId/links - Get all links for an attachment
  fastify.route({
    method: 'GET',
    url: '/attachments/:attachmentId/links',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Attachment Links'],
      summary: 'Get attachment links',
      description: 'Retrieve all entity links for a specific attachment',
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      params: attachmentIdParamsSchema,
      response: {
        200: Type.Object({ links: Type.Array(linkResponseSchema) }),
        401: errorResponseSchemas[401],
        403: errorResponseSchemas[403],
        404: errorResponseSchemas[404],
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
      const params = req.params as typeof attachmentIdParamsSchema.static;

      const links = await attachmentLinkService.getAttachmentLinks(
        new UUID(params.attachmentId),
        principal,
        resolvedTenantId,
      );

      return {
        links: links.map(link => ({
          id: link.id.attributes.value,
          tenantId: link.tenantId.attributes.value,
          attachmentId: link.attachmentId.attributes.value,
          entityType: link.entityType,
          entityId: link.entityId.attributes.value,
          metadata: link.metadata,
          createdAt: link.createdAt.toISOString(),
          createdBy: link.createdBy.attributes.value,
        })),
      };
    },
  });

  // POST /attachments/:attachmentId/links - Create a link
  fastify.route({
    method: 'POST',
    url: '/attachments/:attachmentId/links',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Attachment Links'],
      summary: 'Link attachment to entity',
      description: 'Create a link between an attachment and an entity',
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      params: attachmentIdParamsSchema,
      body: createLinkSchema,
      response: {
        201: linkResponseSchema,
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
            action: 'attachment-link:create',
            resource: (req: FastifyRequest): Resource => {
              return describeResource(req, 'attachment-link', SERVICE_NAME);
            },
          },
        ],
      },
    },
    handler: async (req, reply) => {
      const { principal, resolvedTenantId } = req;
      const params = req.params as typeof attachmentIdParamsSchema.static;
      const body = req.body as typeof createLinkSchema.static;

      const link = await attachmentLinkService.createAttachmentLink(
        new UUID(params.attachmentId),
        body.entityType,
        new UUID(body.entityId),
        body.metadata,
        principal,
        resolvedTenantId,
      );

      return reply.code(201).send({
        id: link.id.attributes.value,
        tenantId: link.tenantId.attributes.value,
        attachmentId: link.attachmentId.attributes.value,
        entityType: link.entityType,
        entityId: link.entityId.attributes.value,
        metadata: link.metadata,
        createdAt: link.createdAt.toISOString(),
        createdBy: link.createdBy.attributes.value,
      });
    },
  });

  // DELETE /attachments/:attachmentId/links/:linkId - Remove a link
  fastify.route({
    method: 'DELETE',
    url: '/attachments/:attachmentId/links/:linkId',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Attachment Links'],
      summary: 'Remove attachment link',
      description: 'Remove a link between an attachment and an entity',
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      params: attachmentLinkParamsSchema,
      response: {
        204: Type.Null(),
        401: errorResponseSchemas[401],
        403: errorResponseSchemas[403],
        404: errorResponseSchemas[404],
      },
    },
    config: {
      auth: {
        requires: [
          {
            action: 'attachment-link:delete',
            resource: (req: FastifyRequest): Resource => {
              return describeResource(req, 'attachment-link', SERVICE_NAME);
            },
          },
        ],
      },
    },
    handler: async (req, reply) => {
      const { principal, resolvedTenantId } = req;
      const params = req.params as typeof attachmentLinkParamsSchema.static;

      await attachmentLinkService.removeAttachmentLink(
        new UUID(params.attachmentId),
        new UUID(params.linkId),
        principal,
        resolvedTenantId,
      );
      return reply.code(204).send();
    },
  });

  // GET /entities/:entityType/:entityId/attachments - Get all attachments for an entity
  fastify.route({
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
      const params = req.params as typeof entityParamsSchema.static;

      const results = await attachmentLinkService.getEntityAttachments(
        params.entityType,
        new UUID(params.entityId),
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
          link: {
            id: result.link.id.attributes.value,
            tenantId: result.link.tenantId.attributes.value,
            attachmentId: result.link.attachmentId.attributes.value,
            entityType: result.link.entityType,
            entityId: result.link.entityId.attributes.value,
            metadata: result.link.metadata,
            createdAt: result.link.createdAt.toISOString(),
            createdBy: result.link.createdBy.attributes.value,
          },
        })),
      };
    },
  });
}
