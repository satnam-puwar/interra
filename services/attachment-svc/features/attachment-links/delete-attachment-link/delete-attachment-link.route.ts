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
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { IDeleteAttachmentLinkUseCase } from './delete-attachment-link.use-case';

// Request schemas
export const attachmentLinkParamsSchema = Type.Object({
  attachmentId: Type.String({ format: 'uuid' }),
  linkId: Type.String({ format: 'uuid' }),
});

export function buildDeleteAttachmentLinkRoute(
  fastify: FastifyInstance,
  DeleteAttachmentLinkUseCase: IDeleteAttachmentLinkUseCase,
): void {
  // DELETE /attachments/:attachmentId/links/:linkId - Remove a link
  fastify.route<{ Params: typeof attachmentLinkParamsSchema.static }>({
    method: 'DELETE',
    url: '/attachments/:attachmentId/links/:linkId',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Attachment Links'],
      summary: 'Remove attachment link',
      description:
        'Remove a link between an attachment and an entity. If this is the last link, the attachment will also be deleted.',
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

      // The repository/service layer is responsible for soft deleting the attachment if this was the last link.
      await DeleteAttachmentLinkUseCase.execute({
        attachmentId: new UUID(attachmentId),
        linkId: new UUID(linkId),
        principal,
        tenantId: resolvedTenantId,
      });

      return reply.code(204).send();
    },
  });
}
