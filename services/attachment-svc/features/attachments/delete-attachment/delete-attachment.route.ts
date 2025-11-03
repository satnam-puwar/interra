import { attachmentIdParamsSchema } from '@features/schemas/';
import type { Resource } from '@intterra/authz';
import {
  describeResource,
  errorResponseSchemas,
  tenantHeaderSchema,
  tenantResolutionMiddleware,
} from '@intterra/http';
import { UUID } from '@intterra/shared-domain/value-objects';
import { Type } from '@sinclair/typebox';
import type { AttachmentServiceMediator } from '@src/bootstrap';
import { SERVICE_NAME } from '@src/service-name';
import { type FastifyPluginCallback, type FastifyRequest } from 'fastify';

export interface DeleteAttachmentRouteOptions {
  mediator: AttachmentServiceMediator;
}

export const deleteAttachmentRoute: FastifyPluginCallback<DeleteAttachmentRouteOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;
  fastify.route<{ Params: typeof attachmentIdParamsSchema.static }>({
    method: 'DELETE',
    url: '/:attachmentId',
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

      await mediator.execute(
        'attachment.delete',
        { principal, resolvedTenantId, logger: req.log },
        {
          id: new UUID(attachmentId),
        },
      );
      return reply.code(204).send();
    },
  });

  done();
};
