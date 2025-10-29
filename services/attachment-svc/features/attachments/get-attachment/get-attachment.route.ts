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
import type { IAttachmentService } from '@src/domain/interfaces';
import { SERVICE_NAME } from '@src/service-name';
import type { FastifyInstance, FastifyRequest } from 'fastify';

export function buildGetAttachmentRoute(
  fastify: FastifyInstance,
  attachmentService: IAttachmentService,
): void {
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
}
