import type { Resource } from '@intterra/authz';
import { describeResource, errorResponseSchemas } from '@intterra/http';
import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from 'service-name';
import { agencyListResponseSchema } from '../schemas/agency.schema';
import { serializeAgencyListResponseDTO } from '@app/dtos/agency.dto';
import { tenantResolutionMiddleware, tenantHeaderSchema } from '@intterra/http';

const agencyRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { agencyService } = fastify.diContainer;

  // === Get All Agencies (for dropdown) ===
  fastify.get(
    '/',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        summary: 'Get all agencies',
        description: 'Retrieve a list of agencies for dropdown usage.',
        tags: ['Agencies'],
        security: [{ bearerAuth: [] }],
        headers: tenantHeaderSchema,
        response: {
          200: agencyListResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'agency:read',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'agency', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal, resolvedTenantId } = request;

      const result = await agencyService.getAgencies(resolvedTenantId, principal);

      return reply.code(200).send(serializeAgencyListResponseDTO(result));
    },
  );
};

export default agencyRoutes;
