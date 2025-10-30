import {
  attachmentIdParamsSchema,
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
import type { IGetAttachmentLinksUseCase } from './get-attachment-link.use-case';

export interface GetAttachmentLinkRouteOptions {
  getAttachmentLinks: IGetAttachmentLinksUseCase;
}

export const getAttachmentLinkRoute: FastifyPluginCallback<GetAttachmentLinkRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  const { getAttachmentLinks } = opts;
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
    handler: async req => {
      const { principal, resolvedTenantId } = req;
      const { attachmentId } = req.params;

      const links = await getAttachmentLinks.execute({
        data: { attachmentId: new UUID(attachmentId) },
        context: { principal, tenantId: resolvedTenantId },
      });

      return {
        links: links.map(link => mapAttachmentLinkToAttachmentLinkResponseDTO(link)),
      };
    },
  });

  done();
};
