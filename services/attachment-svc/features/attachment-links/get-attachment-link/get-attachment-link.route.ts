import {
  attachmentIdParamsSchema,
  attachmentLinkResponseSchema,
  mapAttachmentLinkToAttachmentLinkResponseDTO,
} from '@features/schemas/';
import type { Resource } from '@intterra/authz';
import {
  describeResource,
  errorResponseSchemas,
  extractCtxFromRequest,
  tenantHeaderSchema,
  tenantResolutionMiddleware,
} from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Type } from '@sinclair/typebox';
import type { AttachmentServiceMediator } from '@src/bootstrap';
import { SERVICE_NAME } from '@src/service-name';
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';

export interface GetAttachmentLinkRouteOptions {
  mediator: AttachmentServiceMediator;
}

export const getAttachmentLinkRoute: FastifyPluginCallback<GetAttachmentLinkRouteOptions> = (fastify, opts, done) => {
  fastify.route<{ Params: typeof attachmentIdParamsSchema.static }>({
    method: 'GET',
    url: '/:attachmentId/links',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Attachment Links'],
      summary: 'Get attachment links',
      description: 'Retrieve all entity links for a specific attachment',
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      params: attachmentIdParamsSchema,
      response: {
        200: Type.Object({ links: Type.Array(attachmentLinkResponseSchema) }),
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
    handler: async (req, reply) => {
      const { mediator } = opts;
      const ctx = extractCtxFromRequest(req, SERVICE_NAME);
      const { attachmentId } = req.params;

      const links = await mediator.execute('attachment-link.get', ctx, {
        attachmentId: new UUID(attachmentId),
      });

      return reply.send({
        links: links.map(link => mapAttachmentLinkToAttachmentLinkResponseDTO(link)),
      });
    },
  });

  done();
};
