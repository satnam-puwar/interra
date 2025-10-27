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

export function attachmentLinkRoutes(
  fastify: FastifyInstance,
  attachmentLinkService: IAttachmentLinkService,
): void {
  // GET /attachments/:attachmentId/links - Get all links for an attachment
  fastify.route<{ Params: typeof attachmentIdParamsSchema.static }>({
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
      const { attachmentId } = req.params;

      const links = await attachmentLinkService.getAttachmentLinks(
        new UUID(attachmentId),
        principal,
        resolvedTenantId,
      );

      return {
        links: links.map(link => ({
          id: link.id.attributes.value,
          tenantId: link.attributes.tenantId.attributes.value,
          attachmentId: link.attributes.attachmentId.attributes.value,
          entityType: link.attributes.entityType,
          entityId: link.attributes.entityId.attributes.value,
          metadata: link.attributes.metadata,
          createdAt: link.createdAt.toISOString(),
          createdBy: link.createdBy.attributes.value,
        })),
      };
    },
  });

  // POST /attachments/:attachmentId/links - Create a link
  fastify.route<{
    Params: typeof attachmentIdParamsSchema.static;
    Body: typeof createLinkSchema.static;
  }>({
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
      const { attachmentId } = req.params;
      const { entityType, entityId, metadata } = req.body;

      const link = await attachmentLinkService.createAttachmentLink(
        new UUID(attachmentId),
        entityType,
        new UUID(entityId),
        metadata,
        principal,
        resolvedTenantId,
      );

      return reply.code(201).send({
        id: link.id.attributes.value,
        tenantId: link.attributes.tenantId.attributes.value,
        attachmentId: link.attributes.attachmentId.attributes.value,
        entityType: link.attributes.entityType,
        entityId: link.attributes.entityId.attributes.value,
        metadata: link.attributes.metadata,
        createdAt: link.createdAt.toISOString(),
        createdBy: link.createdBy.attributes.value,
      });
    },
  });

  // DELETE /attachments/:attachmentId/links/:linkId - Remove a link
  fastify.route<{ Params: typeof attachmentLinkParamsSchema.static }>({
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
      const { attachmentId, linkId } = req.params;

      await attachmentLinkService.removeAttachmentLink(
        new UUID(attachmentId),
        new UUID(linkId),
        principal,
        resolvedTenantId,
      );
      return reply.code(204).send();
    },
  });
}
