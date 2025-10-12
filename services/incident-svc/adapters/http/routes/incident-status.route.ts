import type { Resource } from '@intterra/authz';
import { describeResource, errorResponseSchemas } from '@intterra/http';
import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from 'service-name';
import { incidentStatusListResponseSchema } from '../schemas/incident-status.schema';
import { serializeIncidentStatusListResponseDTO } from '@app/dtos/incident-status.dto';
import { tenantResolutionMiddleware, tenantHeaderSchema } from '@intterra/http';

const incidentStatusRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { incidentStatusService } = fastify.diContainer;

  // === Get All Incident Statuses (for dropdown) ===
  fastify.get(
    '/',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        summary: 'Get all incident statuses',
        description: 'Retrieve a list of active incident statuses for dropdown usage.',
        tags: ['Incident Statuses'],
        security: [{ bearerAuth: [] }],
        headers: tenantHeaderSchema,
        response: {
          200: incidentStatusListResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'incident-status:read',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'incident-status', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal, resolvedTenantId } = request;

      const result = await incidentStatusService.getIncidentStatuses(resolvedTenantId, principal);

      return reply.code(200).send(serializeIncidentStatusListResponseDTO(result));
    },
  );
};

export default incidentStatusRoutes;
