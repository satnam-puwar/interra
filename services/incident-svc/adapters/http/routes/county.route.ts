import type { Resource } from '@intterra/authz';
import { describeResource, errorResponseSchemas } from '@intterra/http';
import type { FastifyInstance, FastifyPluginCallback, FastifyRequest } from 'fastify';
import { SERVICE_NAME } from 'service-name';
import { countyListResponseSchema } from '../schemas/county.schema';
import { serializeCountyListResponseDTO } from '@app/dtos/county.dto';

const countyRoutes: FastifyPluginCallback = (fastify: FastifyInstance) => {
  const { countyService } = fastify.diContainer;

  // === Get All Counties (for dropdown) ===
  fastify.get(
    '/',
    {
      schema: {
        summary: 'Get all counties',
        description: 'Retrieve a list of all counties for dropdown usage.',
        tags: ['Counties'],
        security: [{ bearerAuth: [] }],
        response: {
          200: countyListResponseSchema,
          400: errorResponseSchemas[400],
          401: errorResponseSchemas[401],
          403: errorResponseSchemas[403],
        },
      },
      config: {
        auth: {
          requires: [
            {
              action: 'county:read',
              resource: (req: FastifyRequest): Resource =>
                describeResource(req, 'county', SERVICE_NAME),
            },
          ],
        },
      },
    },
    async (request, reply) => {
      const { principal } = request;

      const result = await countyService.getCounties(principal);

      return reply.code(200).send(serializeCountyListResponseDTO(result));
    },
  );
};

export default countyRoutes;
