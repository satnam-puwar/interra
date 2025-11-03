import {
  attachmentIdParamsSchema,
  attachmentResponseSchema,
  mapAttachmentToDTO,
} from '@features/schemas/';
import type { Resource } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import {
  describeResource,
  errorResponseSchemas,
  tenantHeaderSchema,
  tenantResolutionMiddleware,
} from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import type { AttachmentServiceMediator } from '@src/bootstrap';
import { SERVICE_NAME } from '@src/service-name';
import type { FastifyPluginCallback, FastifyRequest } from 'fastify';

export interface GetAttachmentRouteOptions {
  mediator: AttachmentServiceMediator;
}

export const getAttachmentRoute: FastifyPluginCallback<GetAttachmentRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;

  fastify.route<{ Params: typeof attachmentIdParamsSchema.static }>({
    method: 'GET',
    url: '/:attachmentId',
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

      const attachment = await mediator.execute(
        'attachment.get',
        { principal, resolvedTenantId, logger: req.log },
        {
          id: new UUID(attachmentId),
        },
      );

      if (attachment === null || attachment === undefined) {
        throw new NotFoundError(`Attachment not found for attachmentId: ${attachmentId}`);
      }

      return mapAttachmentToDTO(attachment);
    },
  });

  done();
};
