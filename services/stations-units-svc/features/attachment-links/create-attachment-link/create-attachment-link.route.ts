import {
  attachmentLinkResponseSchema,
  mapAttachmentLinkToAttachmentLinkResponseDTO,
} from '@features/schemas/';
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
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';
import type { ICreateAttachmentLinkUseCase } from './create-attachment-link.use-case';

// schemas
const attachmentIdParamsSchema = Type.Object({
  attachmentId: Type.String({ format: 'uuid' }),
});

export const createLinkSchema = Type.Object({
  entityType: Type.String({ minLength: 1, maxLength: 100 }),
  entityId: Type.String({ format: 'uuid' }),
  metadata: Type.Optional(Type.Any()),
});

export interface CreateAttachmentLinkOptions {
  createAttachmentLink: ICreateAttachmentLinkUseCase;
}

export const createAttachmentLinkRoute: FastifyPluginCallback<CreateAttachmentLinkOptions> = (
  fastify,
  opts,
  done,
) => {
  fastify.route<{
    Params: typeof attachmentIdParamsSchema.static;
    Body: typeof createLinkSchema.static;
  }>({
    method: 'POST',
    url: '/:attachmentId/links',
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
        201: attachmentLinkResponseSchema,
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
      const { createAttachmentLink } = opts;
      const link = await createAttachmentLink.execute({
        data: {
          attachmentId: new UUID(attachmentId),
          entityType,
          entityId: new UUID(entityId),
          metadata,
        },
        context: {
          principal,
          tenantId: resolvedTenantId,
        },
      });

      return reply.code(201).send(mapAttachmentLinkToAttachmentLinkResponseDTO(link));
    },
  });

  done();
};
