import type { Resource } from '@intterra/authz';
import { describeResource, errorResponseSchemas } from '@intterra/http';
import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from 'service-name';
import { causeOfFireListResponseSchema } from '../schemas/cause-of-fire.schema';
import { serializeCauseOfFireListResponseDTO } from '@app/dtos/cause-of-fire.dto';
import { tenantResolutionMiddleware, tenantHeaderSchema } from '@intterra/http';

const causeOfFireRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { causeOfFireService } = fastify.diContainer;

  // === Get All Cause of Fires (for dropdown) ===
  fastify.get(
    '/',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        summary: 'Get all cause of fires',
        description: 'Retrieve a list of cause of fires for dropdown usage.',
        tags: ['Cause of Fires'],
        security: [{ bearerAuth: [] }],
        headers: tenantHeaderSchema,
        response: {
          200: causeOfFireListResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'cause-of-fire:read',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'cause-of-fire', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal, resolvedTenantId } = request;

      const result = await causeOfFireService.getCauseOfFires(resolvedTenantId, principal);

      return reply.code(200).send(serializeCauseOfFireListResponseDTO(result));
    },
  );
};

export default causeOfFireRoutes;
