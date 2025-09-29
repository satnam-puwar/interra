import type { Resource } from '@intterra/authz';
import { describeResource, errorResponseSchemas } from '@intterra/http';
import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from 'service-name';
import { incidentTypeListResponseSchema } from '../schemas/incident-type.schema';

const incidentTypeRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { incidentTypeService } = fastify.diContainer;

  // === Get All Incident Types (for dropdown) ===
  fastify.get(
    '/',
    {
      schema: {
        summary: 'Get all incident types',
        description: 'Retrieve a list of active incident types for dropdown usage.',
        tags: ['Incident Types'],
        security: [{ bearerAuth: [] }],
        response: {
          200: incidentTypeListResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'incident-type:read',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'incident-type', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;
      const tenantId = principal.tenantId.attributes.value;

      const result = await incidentTypeService.getIncidentTypes(tenantId, principal);

      return reply.code(200).send(result);
    },
  );
};

export default incidentTypeRoutes;
